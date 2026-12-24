"""Warm local ASGI reads and an offline radar contention check. Never call Wikimedia."""

import argparse
import asyncio
import gzip
import os
import time
from pathlib import Path

import httpx

from backend.main import app
from backend.mediawiki import MediaWiki, Problem


async def bench(path):
    os.environ["VIKIATLAS_SNAPSHOT"] = str(path)

    async def blocked(request):
        raise AssertionError("Unexpected provider request")

    async with (
        httpx.AsyncClient(transport=httpx.MockTransport(blocked)) as upstream,
        httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://local"
        ) as client,
    ):
        wiki = MediaWiki(upstream)
        app.state.wiki = wiki
        for _ in range(45):
            wiki.inbound.take("radar")
        for _ in range(22):
            wiki.outbound.take("radar")
        try:
            wiki.outbound.take("radar")
        except Problem as exc:
            assert exc.status == 429
        else:
            raise AssertionError("Missing radar cap")
        for label, query in [
            ("overview", ""),
            ("group", "view=group&id=13855"),
            ("search", "view=search&q=istanbul"),
            ("neighbors", "view=article&id=13855&limit=48"),
            ("mutual", "view=article&id=13855&direction=mutual"),
            ("path", "view=path&id=13855&target=77658"),
        ]:
            times = []
            for _ in range(31):
                start = time.perf_counter()
                response = await client.get("/api/network?" + query)
                if response.status_code != 200:
                    raise RuntimeError(f"Failed {label} benchmark")
                times.append((time.perf_counter() - start) * 1000)
            print(
                label,
                "p95",
                round(sorted(times[1:])[28], 2),
                "ms",
                len(response.content),
                "bytes",
                len(gzip.compress(response.content)),
                "gzip",
                response.json().get("status", ""),
            )
        assert len(wiki.inbound.calls) == 45 and len(wiki.outbound.calls) == 22
        print("No additional provider admissions or attempts")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("database", type=Path)
    asyncio.run(bench(parser.parse_args().database))
