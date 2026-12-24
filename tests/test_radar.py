"""Synthetic trwiki-shaped inputs only. No live activity is recorded."""

import asyncio
import random
from datetime import UTC, datetime, timedelta

import httpx
import pytest

from backend import atlas
from backend.main import app
from backend.mediawiki import MediaWiki, Problem, Window

pytestmark = pytest.mark.anyio
END = datetime.now(UTC).replace(microsecond=0)


@pytest.fixture
def anyio_backend():
    return "asyncio"


def iso(dt):
    return dt.isoformat().replace("+00:00", "Z")


def edit(n=1, **overrides):
    record = dict(
        type="edit",
        ns=0,
        title="İzmir",
        rcid=n,
        pageid=18,
        revid=n + 100,
        old_revid=n + 99,
        timestamp=iso(END - timedelta(seconds=n % 30)),
        bot=False,
        minor=True,
        redirect=False,
        sha1="visible",
        oldlen=12,
        newlen=24,
    )
    return {**record, **overrides}


def log(n=2, **overrides):
    return dict(
        edit(n),
        type="log",
        logtype="delete",
        logaction="delete",
        logid=n + 200,
        logparams={"unneeded": "discard"},
        **overrides,
    )


def feed(*rows, more=False):
    data = {"batchcomplete": True, "query": {"recentchanges": list(rows)}}
    if more:
        data["continue"] = {"rccontinue": "cursor", "continue": "-||"}
    return data


def revisions():
    def revision(n, text, size):
        return dict(
            revid=n,
            parentid=n - 1,
            size=size,
            sha1="visible",
            timestamp=edit()["timestamp"],
            comment="<b>plain text</b>",
            slots={"main": {"content": text, "contentmodel": "wikitext"}},
        )

    return {
        "batchcomplete": True,
        "query": {
            "pages": [
                dict(
                    ns=0,
                    pageid=18,
                    title="İzmir",
                    revisions=[revision(100, "abcdef", 12), revision(101, "abc<img src=x>def", 24)],
                )
            ]
        },
    }


@pytest.fixture
async def api():
    replies, calls = [], []

    async def upstream(request):
        assert request.url.host == "tr.wikipedia.org" and request.method == "GET"
        assert not {"authorization", "cookie", "x-forwarded-for"}.intersection(request.headers)
        params = request.url.params
        assert params["maxlag"] == "5"
        calls.append(params)
        reply = replies.pop(0)
        if isinstance(reply, Exception):
            raise reply
        return reply if isinstance(reply, httpx.Response) else httpx.Response(200, json=reply)

    async with (
        httpx.AsyncClient(transport=httpx.MockTransport(upstream)) as client,
        httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as local,
    ):
        app.state.wiki = MediaWiki(client)
        yield local, replies, calls
        await app.state.wiki.close()


async def test_two_pages_share_one_read_and_drop_hidden_copies(api):
    client, replies, calls = api
    replies.extend(
        [
            feed(edit(), edit(2), edit(4), log(5), more=True),
            feed(
                edit(2),
                edit(4, sha1hidden=True),
                log(6, actionhidden=True),
                edit(7, title="~2026-1234"),
                edit(8, title="192.0.2.1"),
                edit(9, title="::1"),
                edit(10, title="Başlık", user="discard"),
                more=True,
            ),
        ]
    )
    reads = await asyncio.gather(*(client.get("/api/radar") for _ in range(12)))
    assert all(r.status_code == 200 and r.content == reads[0].content for r in reads)
    assert len(calls) == 2 and calls[1]["rccontinue"] == "cursor"
    assert "user" not in calls[0]["rcprop"] and "comment" not in calls[0]["rcprop"]
    assert calls[0]["rcnamespace"] == "0|1|4|10|14"
    assert "discard" not in reads[0].text
    result = reads[0].json()
    assert result["partial"] and [e["rcid"] for e in result["items"]] == [1, 2, 5, 10]
    assert reads[0].headers["cache-control"] == "no-store"


async def test_log_allowlist_and_creation(api):
    client, replies, calls = api
    logs = [
        dict(log(i + 2), logtype=key[0], logaction=key[1], pageid=0)
        for i, key in enumerate(atlas.LOG_ACTIONS)
    ]
    replies.append(
        feed(
            *logs,
            dict(log(11), logaction="revision"),
            edit(type="new", old_revid=0, oldlen=0, minor=False),
        )
    )
    data = (await client.get("/api/radar")).json()
    assert [r["kind"] for r in data["items"]] == ["new", *atlas.LOG_ACTIONS.values()]
    assert all(e["revision"] is None and e["minor"] is None for e in data["items"][1:])
    assert (await client.get("/api/radar/revision?rcid=2")).status_code == 404
    assert (await client.get("/api/radar/revision?rcid=0")).status_code == 422
    assert len(calls) == 1


@pytest.mark.parametrize(
    "bad",
    [
        feed(edit(old_revid=None)),
        feed(edit(before=0, oldlen=None)),
        feed(edit(minor=None)),
        feed(edit(redirect=None)),
        feed(edit(sha1=True)),
        feed(dict(log(), logid=None)),
        feed(edit(), edit(title="Conflict")),
        feed(edit(ns=2)),
        feed(edit(rcid=False)),
        feed(edit(timestamp="invalid")),
        feed(edit(timestamp=iso(END - timedelta(days=1)))),
        {"query": {"recentchanges": {}}},
        {"query": {"recentchanges": []}},
        {**feed(), "continue": {"titles": "unexpected"}},
        feed(*[edit()] * 101),
        httpx.Response(200, content=b" " * (1024 * 1024 + 1)),
    ],
)
async def test_invalid_sample_never_cached(api, bad):
    client, replies, calls = api
    replies.extend([bad, feed()])
    response = await client.get("/api/radar")
    assert response.status_code == 502 and response.json() == {"error": "upstream"}
    assert (await client.get("/api/radar")).json()["items"] == []
    assert len(calls) == 2


async def test_revision_pair_is_uncached_and_limited_to_sample(api):
    client, replies, calls = api
    replies.extend([feed(edit()), revisions(), {"batchcomplete": True, "query": {"badrevids": {}}}])
    url = "/api/radar/revision?rcid="
    assert (await client.get(url + "200")).status_code == 404
    response = await client.get(url + "1")
    assert response.status_code == 200
    data = response.json()
    assert data["removed"] == "" and data["added"] == "<img src=x>"
    assert data["comment"] == "<b>plain text</b>" and "slots" not in response.text
    assert calls[-1]["revids"] == "101|100" and "user" not in calls[-1]["rvprop"]
    assert (await client.get(url + "1")).status_code == 404
    assert list(app.state.wiki.cache) == [("radar",)]


@pytest.mark.parametrize(
    "case", ["hidden", "parent", "slot", "comment", "suppressed", "page", "mismatch", "bool"]
)
async def test_suppressed_or_inconsistent_revision_is_unavailable(api, case):
    client, replies, _ = api
    response = revisions()
    page = response["query"]["pages"][0]
    previous, current = page["revisions"]
    match case:
        case "hidden":
            previous["sha1hidden"] = True
        case "parent":
            current["parentid"] = 99
        case "slot":
            current["slots"]["main"]["texthidden"] = True
        case "comment":
            current["commenthidden"] = True
        case "suppressed":
            current["suppressed"] = True
        case "page":
            page["title"] = "Moved"
        case "mismatch":
            current["size"] = 10
        case "bool":
            current["size"] = True
    replies.extend([feed(edit()), response])
    res = await client.get("/api/radar/revision?rcid=1")
    assert res.status_code in {404, 502} and "plain text" not in res.text


async def test_large_revision_skips_content_and_omits_address(api):
    client, replies, calls = api
    response = revisions()
    current = response["query"]["pages"][0]["revisions"][1]
    current.update(size=100000, comment="~2026-12345")
    replies.extend([feed(edit(newlen=100000)), response])
    data = (await client.get("/api/radar/revision?rcid=1")).json()
    assert "content" not in calls[-1]["rvprop"]
    assert data["comment"] is None and data["added"] is None
    assert atlas.changed_span("", "192.0.2.123") == (None, None)
    assert len(atlas.changed_span("", "abc" * 500)[1]) == 320


async def test_pressure_cancellation_and_invalid_encoding(api):
    client, replies, calls = api
    replies.append(httpx.DecodingError("invalid"))
    assert (await client.get("/api/radar")).status_code == 502
    replies.append(httpx.Response(429, headers={"Retry-After": "120"}))
    for _ in range(2):
        response = await client.get("/api/radar")
        assert response.status_code == 503 and int(response.headers["Retry-After"]) >= 119
    assert len(calls) == 2
    gate = Window(3)
    gate.take("radar")
    with pytest.raises(Problem):
        gate.take("radar")
    wiki = app.state.wiki
    wait = asyncio.Event()
    started = asyncio.Event()

    async def load():
        started.set()
        await wait.wait()

    task = asyncio.create_task(wiki.cached(("radar",), 15, load))
    await started.wait()
    await wiki.close()
    with pytest.raises(asyncio.CancelledError):
        await task
    assert not wiki.pending


async def test_replay_ten_thousand_synthetic_deliveries():
    # 100 batches with seeded out-of-order delivery and 10% duplicates.
    rng = random.Random(301)
    published = set()
    failures = 0

    class Replay:
        async def read(self, **params):
            if self.down:
                raise Problem(503, "busy", 5)
            return self.batch

    wiki = Replay()
    for batch in range(100):
        end = END - timedelta(seconds=20 * (99 - batch))
        records = []
        for i in range(batch * 90 + 1, (batch + 1) * 90 + 1):
            if i % 10 == 0:
                row = log(i)
            elif i % 9 == 0:
                row = edit(i, type="new", old_revid=0, oldlen=0)
            else:
                row = edit(i, bot=i % 3 == 0, minor=i % 4 == 0, ns=1 if i % 7 == 0 else 0)
            records.append(dict(row, timestamp=iso(end - timedelta(seconds=i % 30))))
        records.extend(rng.sample(records, 10))
        rng.shuffle(records)
        wiki.batch = feed(*records)
        wiki.down = batch in {7, 42, 89}
        if wiki.down:
            with pytest.raises(Problem):
                await atlas.activity(wiki, end)
            failures += 1
            wiki.down = False
        result = await atlas.activity(wiki, end)
        events = result["items"]
        assert len(events) == 90 and not result["partial"]
        assert events == sorted(events, key=lambda e: (e.timestamp, e.rcid), reverse=True)
        for event in events:
            assert event.rcid not in published
            published.add(event.rcid)
    assert failures == 3 and published == set(range(1, 9001))
