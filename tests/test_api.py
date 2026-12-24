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
    return {"query": data}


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
            {"parse": {"links": []}},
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
    results.extend([query(pages=[root]), {"parse": {"links": []}}])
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
                    "links": [
                        {"ns": 0, "exists": True, "title": "A"},
                        {"ns": 0, "exists": True, "title": "C"},
                        {"ns": 1, "exists": True, "title": "Talk"},
                        {"ns": 0, "title": "Missing"},
                    ]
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
            query(pages=[page(1, "A", lastrevid=9)]),
            {"parse": {"links": []}},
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
