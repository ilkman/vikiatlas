import asyncio
import json
from datetime import UTC, datetime, timedelta
from email.utils import format_datetime
from pathlib import Path

import httpx
import pytest

from backend.atlas import Graph, normalize, sample
from backend.main import app
from backend.mediawiki import MediaWiki, Window, retry_seconds

pytestmark = pytest.mark.anyio


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.fixture
async def api():
    requests, results = [], []

    async def upstream(request):
        assert request.method == "GET"
        assert "cookie" not in request.headers
        assert request.url.host == "tr.wikipedia.org"
        assert request.url.params["action"] in {"query", "parse"}
        assert request.url.params["maxlag"] == "5"
        assert "https://github.com/ilkman/vikiatlas" in request.headers["user-agent"]
        requests.append(request.url.params)
        await asyncio.sleep(0)
        result = results.pop(0)
        if isinstance(result, Exception):
            raise result
        return result if isinstance(result, httpx.Response) else httpx.Response(200, json=result)

    async with (
        httpx.AsyncClient(transport=httpx.MockTransport(upstream)) as client,
        httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as local,
    ):
        app.state.wiki = MediaWiki(client)
        yield local, results, requests


def page(n, title, **extra):
    return {"ns": 0, "title": title, "pageid": n, **extra}


def query(**data):
    return {"batchcomplete": True, "query": data}


async def test_health_and_privacy_headers(api):
    client, _, calls = api
    res = await client.get("/api/health")
    assert res.json() == {"status": "ok"}
    assert res.headers["referrer-policy"] == "no-referrer"
    assert "frame-ancestors 'none'" in res.headers["content-security-policy"]
    assert res.headers["cache-control"] == "no-store"
    assert not calls


@pytest.mark.parametrize("title", ["", " ", "A|B", "#", "x\x00", "x\n", "a" * 256, "İ" * 128])
async def test_invalid_is_local(api, title):
    client, _, requests = api
    res = await client.get("/api/graph", params={"title": title})
    assert res.status_code == 422 and res.json() == {"error": "invalid"}
    assert not requests


async def test_search_pages_and_coalescing(api):
    client, results, requests = api
    results.extend(
        [
            query(prefixsearch=[page(i + 1, f"İzmir {i}") for i in range(9)]),
            query(prefixsearch=[page(8, "İzmir 8")]),
        ]
    )
    url = "/api/search?q=izmir"
    first, duplicate = await asyncio.gather(client.get(url), client.get(url))
    assert first.json() == duplicate.json()
    assert len(first.json()["hits"]) == 8 and first.json()["next_offset"] == 8
    assert len(requests) == 1 and requests[0]["pssearch"] == "İzmir"
    second = await client.get(url + "&offset=8")
    assert second.json()["next_offset"] is None and requests[1]["psoffset"] == "8"
    assert (await client.get(url + "&offset=80")).status_code == 422
    assert (await client.get(url + "&offset=1")).status_code == 422


def test_turkish_initial_case_and_normalization():
    assert normalize("  izmir  ") == "İzmir"
    assert normalize("ısparta") == "Isparta"
    assert normalize("I\u0307stanbul_Boğazı") == "İstanbul Boğazı"


async def test_moved_title_during_batch_is_not_cached(api):
    client, results, _ = api
    root = page(1, "A", lastrevid=1, linkshere=[page(2, "B")])
    results.extend(
        [
            query(pages=[root]),
            {"parse": {"links": [], "pageid": 1, "revid": 1, "wikitext": ""}},
            {
                **query(pages=[root, page(2, "B")]),
                "continue": {"continue": "||", "plcontinue": "2|0|A"},
            },
            query(pages=[page(3, "B", links=[{"title": "A"}])]),
        ]
    )
    res = await client.get("/api/graph?title=A")
    assert res.status_code == 502 and res.json() == {"error": "upstream"}
    assert not app.state.wiki.cache


async def test_bounded_partial_response(api):
    client, results, requests = api
    root = page(1, "A", lastrevid=1, linkshere=[page(2, "B")])
    results.extend(
        [query(pages=[root]), {"parse": {"links": [], "pageid": 1, "revid": 1, "wikitext": ""}}]
    )
    for token in ["2|0|A", "2|0|B"]:
        results.append(
            {
                **query(pages=[root, page(2, "B", links=[{"title": "A"}])]),
                "continue": {"continue": "||", "plcontinue": token},
            }
        )
    data = (await client.get("/api/graph?title=A")).json()
    assert data["partial"] and data["edges"] == [[2, 1]]
    assert len(requests) == 4


async def test_bounded_verified_graph_and_continuation(api):
    client, results, requests = api
    root = page(1, "Merkez", lastrevid=321, linkshere=[page(3, "B")])
    cursor = {"continue": "||", "plcontinue": "1|0|B"}
    results.extend(
        [
            query(pages=[root]),
            {
                "parse": {
                    "pageid": 1,
                    "revid": 321,
                    "wikitext": "[[A]] [[C]] [[Talk]] [[Missing]]",
                    "links": [
                        {"ns": 0, "exists": True, "title": "A"},
                        {"ns": 0, "exists": True, "title": "C"},
                        {"ns": 1, "exists": True, "title": "Talk"},
                        {"ns": 0, "title": "Missing"},
                    ],
                }
            },
            {
                **query(
                    pages=[
                        {**root, "links": [{"title": "A"}, {"title": "Merkez"}]},
                        page(2, "A", links=[{"title": "Merkez"}, {"title": "B"}]),
                        page(4, "C"),
                    ]
                ),
                "continue": cursor,
            },
            query(pages=[page(3, "B", links=[{"title": "Merkez"}])]),
        ]
    )
    url = "/api/graph?title=Alias"
    res = await client.get(url)
    assert res.status_code == 200 and res.json() == (await client.get(url)).json()
    data = res.json()
    assert data["center"] == {"id": 1, "title": "Merkez"}
    assert data["edges"] == [[1, 2], [2, 1], [2, 3], [3, 1]]
    assert len(data["nodes"]) == 3 and not data["partial"]
    assert requests[1]["oldid"] == "321" and requests[1]["section"] == "0"
    assert set(requests[2]["pltitles"].split("|")) == {"Merkez", "A", "B", "C"}
    assert requests[3]["plcontinue"] == cursor["plcontinue"] and len(requests) == 4


async def test_empty_and_non_article(api):
    client, results, requests = api
    results.extend(
        [
            query(pages=[page(1, "A", lastrevid=1)]),
            {"parse": {"links": [], "pageid": 1, "revid": 1, "wikitext": ""}},
            query(pages=[{"ns": 0, "missing": True}]),
            query(pages=[page(2, "B", ns=1)]),
        ]
    )
    data = (await client.get("/api/graph?title=A")).json()
    assert len(data["nodes"]) == 1 and data["edges"] == []
    for name in ["Missing", "B"]:
        assert (await client.get("/api/graph?title=" + name)).status_code == 404
    assert len(requests) == 4


async def test_bad_upstream_does_not_poison_cache(api):
    client, results, _ = api
    results.extend(
        [
            query(),
            query(prefixsearch=[{"ns": 0}]),
            httpx.Response(200, text="oops"),
            query(prefixsearch=[]),
            query(pages=[page(1, "A")]),
        ]
    )
    for _ in range(3):
        res = await client.get("/api/search?q=test")
        assert res.status_code == 502 and res.json() == {"error": "upstream"}
    assert (await client.get("/api/search?q=test")).json()["hits"] == []
    assert (await client.get("/api/graph?title=A")).status_code == 502


async def test_rate_limit_and_retry_after(api):
    client, results, requests = api
    results.append(httpx.Response(429, headers={"Retry-After": "120"}))
    for url in ["/api/search?q=A", "/api/graph?title=B"]:
        res = await client.get(url)
        assert res.status_code == 503 and int(res.headers["retry-after"]) >= 119
    assert len(requests) == 1
    future = format_datetime(datetime.now(UTC) + timedelta(seconds=40))
    assert 38 <= retry_seconds(future) <= 40 and retry_seconds("no") == 0
    app.state.wiki.inbound = Window(1)
    await client.get("/api/search?q=A")
    assert (await client.get("/api/search?q=B")).status_code == 429


async def test_transient_backoff_and_expiry(api, monkeypatch):
    client, results, requests = api
    waits = []

    async def record(delay):
        if delay:
            waits.append(delay)

    monkeypatch.setattr(asyncio, "sleep", record)
    results.extend(
        [
            httpx.ReadTimeout("timeout"),
            httpx.Response(502),
            query(prefixsearch=[]),
            query(prefixsearch=[page(5, "C")]),
        ]
    )
    url = "/api/search?q=C"
    assert (await client.get(url)).json()["hits"] == [] and waits == [1, 2]
    wiki = app.state.wiki
    key = next(iter(wiki.cache))
    wiki.cache[key] = (0, wiki.cache[key][1])
    assert len((await client.get(url)).json()["hits"]) == 1 and len(requests) == 4


def test_limits_and_snapshot_integrity():
    many = [page(n, "A" + str(n), exists=True) for n in range(3000)]
    assert len(sample(many, many, "A")) == 24
    long = [page(n, "İ" * 110 + str(n), exists=True) for n in range(40)]
    assert len("|".join(sample(long, long, "A")).encode()) <= 1100
    data = Graph.model_validate(
        json.loads(Path("frontend/public/data/istanbul.json").read_text(encoding="utf-8"))
    )
    ids = {n.id for n in data.nodes}
    assert data.center.id == 13855 and data.project == "trwiki"
    assert len(ids) == len(data.nodes) <= 25
    assert len(set(data.edges)) == len(data.edges) <= 600
    assert all(a in ids and b in ids and a != b for a, b in data.edges)
    assert all(
        (n, data.center.id) in data.edges or (data.center.id, n) in data.edges
        for n in ids - {data.center.id}
    )


def tag(name):
    return {"ns": 10, "title": "Şablon:" + name}


async def test_tag_query_category_and_paging(api):
    client, results, calls = api
    cat = {"ns": 14, "title": "Kategori:İzmir"}
    base = {"templates": [tag("Ek kaynak gerekli")], "lastrevid": 55, "categories": [cat]}
    results.append(
        {
            **query(
                pages=[
                    page(1, "A", **base),
                    page(2, "B", **base, redirect=True),
                    page(3, "C", **base, pageprops={"disambiguation": ""}),
                    page(4, "D", **{**base, "categories": []}),
                    page(5, "E", **{**base, "templates": [tag("Düzenle")]}),
                ]
            ),
            "continue": {"gsroffset": 12, "continue": "gsroffset||"},
        }
    )
    url = "/api/discover?kind=citations&scope=category&q=izmir"
    response = await client.get(url)
    assert response.status_code == 200 and response.content == (await client.get(url)).content
    data = response.json()
    assert data["items"] == [{"page": {"id": 1, "title": "A"}, "revision": 55, "target": None}]
    assert data["next_offset"] == 12 and data["source"] == "Şablon:Ek kaynak gerekli"
    assert data["fetched_at"].endswith("Z") and data["project"] == "trwiki"
    assert len(calls) == 1 and calls[0]["clcategories"] == cat["title"]
    results.append({"batchcomplete": True})
    assert (await client.get(url + "&offset=12")).json()["items"] == []
    assert calls[-1]["gsroffset"] == "12"
    results.append(query(pages=[]))
    await client.get("/api/discover?kind=inline&scope=topic&q=ısparta")
    assert calls[-1]["gsrsearch"] == '"Isparta" hastemplate:"Kaynak belirt"'


@pytest.mark.parametrize("kind,field", [("orphan", "linkshere"), ("uncategorized", "categories")])
async def test_negative_checks_require_complete_properties(api, kind, field):
    client, results, _ = api
    first = page(1, "A", lastrevid=55, templates=[tag("Öksüz")])
    data = query(pages=[first, {**first, "pageid": 2, "title": "B", field: [{"title": "B"}]}])
    url = "/api/discover?kind=" + kind
    results.extend([data, {**data, "continue": {"continue": "x", "clcontinue": "1"}}])
    assert [i["page"]["id"] for i in (await client.get(url)).json()["items"]] == [1]
    result = (await client.get(url + "&offset=12")).json()
    assert result["partial"] and not result["items"]


@pytest.mark.parametrize(
    "params",
    [
        "kind=red",
        "kind=red&q=A&offset=12",
        "kind=other",
        "kind=inline&q=x",
        "kind=orphan&scope=topic&q=incategory:Film",
        "kind=uncategorized&scope=category&q=X",
        "kind=citations&offset=84",
        "kind=inline&scope=category&q=a%22b",
    ],
)
async def test_invalid_discovery_never_reaches_provider(api, params):
    client, _, calls = api
    result = await client.get("/api/discover?" + params)
    assert result.status_code == 422 and not calls


def parsed(text, titles, exists=True):
    return {
        "parse": {
            "pageid": 1,
            "revid": 5,
            "wikitext": text,
            "links": [{"ns": 0, "title": t, "exists": exists} for t in titles],
        }
    }


async def test_red_requires_current_missing_and_source_link(api):
    client, results, calls = api
    root = page(1, "A", lastrevid=5, length=123)
    titles = ["B", "C", "D", "E", "F", "G"]
    pages = [
        dict(root, links=[{"ns": 0, "title": t} for t in titles[:-1]]),
        page(2, "C", redirect=True),
        page(3, "D"),
        {"ns": 0, "title": "E", "invalid": True},
        *[{"ns": 0, "title": t, "missing": True} for t in ("B", "G")],
    ]
    results.extend(
        [
            query(pages=[root]),
            parsed(" ".join(f"[[{t}]]" for t in titles), titles, False),
            query(pages=pages),
        ]
    )
    data = (await client.get("/api/discover?kind=red&q=A")).json()
    assert [i["target"] for i in data["items"]] == ["B"]
    assert data["items"][0]["page"]["id"] == 1 and "redirects" not in calls[-1]
    results.extend(
        [query(pages=[root]), parsed("[[B]]", ["B"], False), query(pages=[dict(root, lastrevid=6)])]
    )
    assert (await client.get("/api/discover?kind=red&q=Other")).status_code == 502


async def test_lead_prefilter_redirect_and_drift(api):
    client, results, calls = api
    root = page(1, "A", lastrevid=5)
    lead = parsed(
        "{{Infobox|[[B]]{{a}}}}<ref>[[C]]</ref>[[izmir|İ]] <!-- [[D]] --> [[Alias]]",
        ["B", "C", "D", "İzmir", "Alias"],
    )
    results.extend(
        [
            query(pages=[root], redirects=[{"from": "X", "to": "A"}]),
            lead,
            query(
                pages=[
                    dict(root, links=[{"title": "İzmir"}, {"title": "Alias"}]),
                    page(2, "İzmir"),
                    page(3, "Alias", redirect=True),
                ]
            ),
        ]
    )
    data = (await client.get("/api/graph?title=X")).json()
    assert data["edges"] == [[1, 2]] and data["lead_ids"] == [2]
    assert data["redirected_from"] == "X" and data["excluded_redirects"] == 1
    assert calls[-1]["pltitles"] == "A|İzmir|Alias"
    results.extend([query(pages=[root]), lead, query(pages=[dict(root, lastrevid=6)])])
    assert (await client.get("/api/graph?title=A")).status_code == 502


async def test_budget_reserve_and_cache(api):
    client, results, calls = api
    results.extend([query(prefixsearch=[]), query(pages=[]), query(pages=[])])
    wiki = app.state.wiki
    for _ in range(70):
        wiki.outbound.take("graph")
    assert (await client.get("/api/graph?title=A")).status_code == 429
    assert (await client.get("/api/search?q=B")).status_code == 200
    assert (await client.get("/api/discover?kind=cleanup")).status_code == 200
    assert (await client.get("/api/discover?kind=cleanup")).status_code == 200
    assert len(calls) == 2 and len(wiki.outbound.calls) == 72


async def test_fair_interleave_and_duplicate_join():
    order = []
    entered = asyncio.Event()
    release = asyncio.Event()

    async def upstream(request):
        name = request.url.params["titles"]
        order.append(name)
        if name == "A":
            entered.set()
            await release.wait()
        return httpx.Response(200, json=query(pages=[]))

    async with httpx.AsyncClient(transport=httpx.MockTransport(upstream)) as client:
        wiki = MediaWiki(client)

        async def graph():
            await wiki.read(titles="A")
            return await wiki.read(titles="B")

        running = asyncio.create_task(wiki.cached(("graph", "A"), 30, graph))
        await entered.wait()
        duplicate = asyncio.create_task(wiki.cached(("graph", "A"), 30, graph))
        other = asyncio.create_task(wiki.cached(("search", "C"), 30, lambda: wiki.read(titles="C")))
        await asyncio.sleep(0)
        await asyncio.sleep(0)
        release.set()
        await asyncio.gather(running, duplicate, other)
        assert order == ["A", "C", "B"]


async def test_malformed_negative_evidence_and_incomplete_batches(api):
    client, results, _ = api
    root = page(1, "A", lastrevid=5, templates=[tag("Öksüz")])
    results.extend(
        [
            query(pages=[dict(root, linkshere=None)]),
            query(pages=[dict(root, categories={})]),
            {"query": {"pages": [root]}},
        ]
    )
    for kind in ("orphan", "uncategorized"):
        assert (await client.get("/api/discover?kind=" + kind)).status_code == 502
    data = (await client.get("/api/discover?kind=orphan")).json()
    assert data["partial"] and not data["items"]


async def test_reservations_cookies_and_unicode(api):
    client, results, calls = api
    results.extend(
        [
            httpx.Response(200, json=query(prefixsearch=[]), headers={"Set-Cookie": "x=1"}),
            query(pages=[]),
            httpx.Response(429, headers={"Retry-After": "9" * 400}),
        ]
    )
    wiki = app.state.wiki
    await client.get("/api/search?q=B")
    for _ in range(159):
        wiki.inbound.take("search")
    assert (await client.get("/api/search?q=B")).status_code == 429
    assert (
        await client.get("/api/discover?kind=inline&scope=topic&q=I\u0307zmir")
    ).status_code == 200
    assert "İzmir" in calls[-1]["gsrsearch"]
    assert (await client.get("/api/graph?title=A")).status_code == 503


async def test_neighbor_revision_drift(api):
    client, results, _ = api
    root = page(1, "A", lastrevid=5)
    results.extend(
        [
            query(pages=[root]),
            parsed("[[B]]", ["B"]),
            {
                **query(pages=[root, page(2, "B", lastrevid=6, links=[{"title": "A"}])]),
                "continue": {"continue": "x", "plcontinue": "2|0|A"},
            },
            query(pages=[page(2, "B", lastrevid=7)]),
        ]
    )
    assert (await client.get("/api/graph?title=A")).status_code == 502


async def test_red_limits_and_disambiguation(api):
    client, results, calls = api
    root = page(1, "A", lastrevid=5, length=123)
    titles = [f"Name {i}" for i in range(17)]
    links = [{"ns": 0, "title": t} for t in titles[:12]]
    results.extend(
        [
            query(pages=[dict(root, length=512_001)]),
            query(pages=[dict(root, pageprops={"disambiguation": ""})]),
            query(pages=[root]),
            parsed(" ".join(f"[[{t}]]" for t in titles), titles, False),
            query(pages=[dict(root, links=links), *[dict(p, missing=True) for p in links]]),
        ]
    )
    url = "/api/discover?kind=red&q=A"
    assert (await client.get(url)).json() == {"error": "large"}
    assert (await client.get(url)).status_code == 422
    data = (await client.get(url)).json()
    assert data["partial"] and len(data["items"]) == 12
    assert len(calls) == 5 and calls[-1]["pltitles"] == "|".join(titles[:12])


async def test_generator_warning_not_cached(api):
    client, results, calls = api
    results.extend(
        [{**query(pages=[]), "warnings": {"main": "Unsupported filter"}}, query(pages=[])]
    )
    url = "/api/discover?kind=cleanup"
    assert (await client.get(url)).status_code == 502
    assert (await client.get(url)).json()["items"] == [] and len(calls) == 2
    assert retry_seconds("0000000000001") == 1
