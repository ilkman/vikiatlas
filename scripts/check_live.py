"""Opt-in live smoke test. Run as python -m scripts.check_live from the root."""

import argparse
import asyncio
import gzip
import json
import statistics
import time
from pathlib import Path

import httpx

from backend.atlas import Graph, Search
from backend.main import app


async def check(refresh: bool):
    async with (
        app.router.lifespan_context(app),
        httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://local") as local,
    ):

        async def timed(path: str):
            start = time.perf_counter()
            response = await local.get(path)
            response.raise_for_status()
            return response, (time.perf_counter() - start) * 1000

        hits, search_ms = await timed("/api/search?q=istanbul")
        matches = Search.model_validate_json(hits.content)
        assert any(p.title == "İstanbul" for p in matches.hits)
        print(f"Search {len(matches.hits)} hits, {search_ms:.1f} ms")
        url = "/api/graph?title=İstanbul"
        response, cold = await timed(url)
        graph = Graph.model_validate_json(response.content)
        ids = {n.id for n in graph.nodes}
        assert graph.project == "trwiki" and graph.center.id == 13855
        assert 1 < len(ids) == len(graph.nodes) <= 25
        assert len(set(graph.edges)) == len(graph.edges) <= 600
        assert all(a in ids and b in ids and a != b for a, b in graph.edges)
        assert not graph.partial
        print(
            f"Graph {len(ids)} articles, {len(graph.edges)} links, {cold:.1f} ms cold, "
            f"{len(response.content)} bytes, revision {graph.revision}, {graph.fetched_at}"
        )
        attempts = len(app.state.wiki.outbound.calls)
        timings = []
        for _ in range(30):
            cached, ms = await timed(url)
            assert cached.content == response.content
            timings.append(ms)
        assert attempts == len(app.state.wiki.outbound.calls)
        print(
            f"Warm n=30, median {statistics.median(timings):.2f} ms, "
            f"p95 {sorted(timings)[28]:.2f} ms. Total upstream calls {attempts}"
        )
        if refresh:
            await asyncio.to_thread(
                Path("frontend/public/data/istanbul.json").write_text,
                json.dumps(response.json(), ensure_ascii=False, indent=2) + "\n",
                encoding="utf-8",
                newline="\n",
            )
        return sorted(timings)[28]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--refresh-example", action="store_true", help="Replace the dated example")
    options = parser.parse_args()
    p95 = asyncio.run(check(options.refresh_example))
    assert p95 < 100, "Cached API p95 exceeded 100 ms"
    for suffix in ("js", "css"):
        assets = list(Path("dist/assets").glob(f"*.{suffix}"))
        if assets:
            size = sum(len(gzip.compress(asset.read_bytes())) for asset in assets)
            print(f"{suffix} gzip: {size:,} bytes")
            assert size <= {"js": 160_000, "css": 20_000}[suffix]
