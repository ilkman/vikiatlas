"""Opt-in live smoke test. Run as python -m scripts.check_live from the root."""

import argparse
import asyncio
import gzip
import json
import statistics
import time
from pathlib import Path

import httpx

from backend.atlas import Discovery, Graph, Search
from backend.main import app


async def check(refresh: bool, discovery: bool):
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
        print(f"Lead {len(graph.lead_ids or [])}, excluded redirects {graph.excluded_redirects}")
        print([n.title for n in graph.nodes])
        if discovery:
            for query in (
                "citations",
                "inline",
                "cleanup",
                "orphan",
                "uncategorized",
                "citations&scope=topic&q=İstanbul",
                "citations&scope=category&q=Örümcekler",
                "red&q=Ankara",
            ):
                # This is an opt-in evidence spot check. Space out distinct cold samples.
                await asyncio.sleep(1)
                url = "/api/discover?kind=" + query
                result, ms = await timed(url)
                feed = Discovery.model_validate_json(result.content)
                print(
                    query,
                    f"{ms:.1f} ms",
                    len(result.content),
                    feed.fetched_at,
                    "items",
                    len(feed.items),
                    "partial",
                    feed.partial,
                    "next",
                    feed.next_offset,
                )
                print([(i.page.title, i.revision, i.target) for i in feed.items[:3]])
                before = len(app.state.wiki.outbound.calls)
                warm = []
                for _ in range(30 if query == "citations" else 1):
                    cached, elapsed = await timed(url)
                    assert cached.content == result.content
                    warm.append(elapsed)
                if len(warm) == 30:
                    print(
                        f"Discovery warm n=30, median {statistics.median(warm):.2f} ms, "
                        f"p95 {sorted(warm)[28]:.2f} ms"
                    )
                assert before == len(app.state.wiki.outbound.calls)
            print("Total attempts", len(app.state.wiki.outbound.calls))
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
    parser.add_argument("--discovery", action="store_true", help="Also sample discovery feeds")
    options = parser.parse_args()
    p95 = asyncio.run(check(options.refresh_example, options.discovery))
    assert p95 < 100, "Cached API p95 exceeded 100 ms"
    for suffix in ("js", "css"):
        assets = list(Path("dist/assets").glob(f"*.{suffix}"))
        if assets:
            size = sum(len(gzip.compress(asset.read_bytes())) for asset in assets)
            print(f"{suffix} gzip: {size:,} bytes")
            assert size <= {"js": 160_000, "css": 20_000}[suffix]
