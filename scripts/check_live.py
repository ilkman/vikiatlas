"""Opt-in live smoke test. Run as python -m scripts.check_live from the root."""

import argparse
import asyncio
import gzip
import json
import re
import sqlite3
import statistics
import time
from contextlib import closing
from datetime import UTC, datetime
from pathlib import Path

import httpx

from backend.atlas import Activity, ArticleReport, Discovery, Graph, Inspection, Search
from backend.main import app
from backend.mediawiki import MediaWiki


def sample_items(snapshot: Path):
    with closing(sqlite3.connect(snapshot.resolve().as_uri() + "?mode=ro", uri=True)) as db:
        rows = db.execute("""SELECT item,title FROM article WHERE id % 4093=0
                        AND item IS NOT NULL ORDER BY id LIMIT 100""").fetchall()
    if len(dict(rows)) != 100 or any(not re.fullmatch(r"Q[1-9][0-9]{0,18}", i) for i, _ in rows):
        raise ValueError("Insufficient unique items")
    return rows


async def sitelinks(snapshot: Path):
    """Two bounded Wikidata reads. Report agreement without logging titles."""
    rows = await asyncio.to_thread(sample_items, snapshot)
    matches = 0
    async with httpx.AsyncClient(timeout=6, follow_redirects=False) as client:
        provider = MediaWiki(client)
        for start in (0, 50):
            batch = rows[start : start + 50]
            if start:
                await asyncio.sleep(1)
            async with asyncio.timeout(22):
                result = await provider.read(
                    action="wbgetentities",
                    props="sitelinks",
                    sitefilter="trwiki",
                    ids="|".join(i for i, _ in batch),
                )
            for key, title in batch:
                entity = result["entities"].get(key, {})
                record = entity.get("sitelinks", {}).get("trwiki", {})
                matches += int(entity.get("id") == key and record.get("title") == title)
    print(datetime.now(UTC), matches, "of 100 current trwiki sitelinks agreed")


async def check(refresh: bool, discovery: bool, radar: bool, article: bool = False):
    async with (
        app.router.lifespan_context(app),
        httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://local") as local,
    ):

        async def timed(path: str):
            start = time.perf_counter()
            response = await local.get(path)
            response.raise_for_status()
            return response, (time.perf_counter() - start) * 1000

        if article:
            path = "/api/article?title=Ferrari"
            response, cold = await timed(path)
            report = ArticleReport.model_validate_json(response.content)
            assert report.project == "trwiki" and report.id == 698
            attempts = len(app.state.wiki.outbound.calls)
            warm = []
            for _ in range(30):
                cached, elapsed = await timed(path)
                assert response.content == cached.content
                warm.append(elapsed)
            assert len(app.state.wiki.outbound.calls) == attempts
            print(
                f"Article {report.fetched_at} revision {report.revision} "
                f"{len(response.content)} bytes, {attempts} attempts, cold {cold:.1f} ms, "
                f"warm p95 {sorted(warm)[28]:.2f} ms, {report.ref_count} refs"
            )
            return sorted(warm)[28]

        if radar:
            response, cold = await timed("/api/radar")
            sample = Activity.model_validate_json(response.content)
            print(
                f"Radar {sample.fetched_at} {cold:.1f} ms, {len(response.content)} bytes",
                len(sample.items),
                "events, partial",
                sample.partial,
            )
            print(
                {
                    k: sum(i.kind == k for i in sample.items)
                    for k in sorted({i.kind for i in sample.items})
                }
            )
            attempts = len(app.state.wiki.outbound.calls)
            warm = []
            for _ in range(30):
                cached, elapsed = await timed("/api/radar")
                assert cached.content == response.content
                warm.append(elapsed)
            assert attempts == len(app.state.wiki.outbound.calls)
            print(f"Warm n=30, p95 {sorted(warm)[28]:.2f} ms, {attempts} feed reads")
            event = next(
                (
                    i
                    for i in sample.items
                    if i.kind == "edit" and i.ns == 0 and i.before + i.after <= 65536
                ),
                None,
            )
            if event:
                await asyncio.sleep(1)
                response, elapsed = await timed(f"/api/radar/revision?rcid={event.rcid}")
                detail = Inspection.model_validate_json(response.content)
                assert detail.revision == event.revision and detail.parent == event.parent
                print(
                    f"Revision pair verified in {elapsed:.1f} ms, excerpt available",
                    detail.added is not None,
                    "attempts",
                    len(app.state.wiki.outbound.calls),
                )
            return sorted(warm)[28]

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
    parser.add_argument("--radar", action="store_true", help="Only sample activity and one edit")
    parser.add_argument("--article", action="store_true", help="Only sample one article report")
    parser.add_argument(
        "--sitelinks", type=Path, help="Compare 100 local items to current Wikidata"
    )
    options = parser.parse_args()
    if options.article and (
        options.sitelinks or options.radar or options.discovery or options.refresh_example
    ):
        parser.error("--article runs separately")
    if options.sitelinks:
        if options.radar or options.discovery or options.refresh_example:
            parser.error("--sitelinks runs separately")
        asyncio.run(sitelinks(options.sitelinks))
        raise SystemExit(0)
    if options.radar and (options.refresh_example or options.discovery):
        parser.error("--radar runs separately")
    p95 = asyncio.run(
        check(options.refresh_example, options.discovery, options.radar, options.article)
    )
    assert p95 < 100, "Cached API p95 exceeded 100 ms"
    for suffix in ("js", "css"):
        assets = list(Path("dist/assets").glob(f"*.{suffix}"))
        if assets:
            size = sum(len(gzip.compress(asset.read_bytes())) for asset in assets)
            print(f"{suffix} gzip: {size:,} bytes")
            assert size <= {"js": 160_000, "css": 20_000}[suffix]
