"""One process-wide budget for reads from fixed Wikimedia origins."""

import asyncio
import json
import math
import time
from collections import OrderedDict, deque
from collections.abc import Awaitable, Callable
from contextvars import ContextVar
from datetime import UTC, datetime
from email.utils import parsedate_to_datetime
from typing import Any

import httpx

API = "https://tr.wikipedia.org/w/api.php"
WIKIDATA = "https://www.wikidata.org/w/api.php"
EDITIONS = {
    "trwiki": API,
    "enwiki": "https://en.wikipedia.org/w/api.php",
    "dewiki": "https://de.wikipedia.org/w/api.php",
}
USER_AGENT = "VikiAtlas/0.2 (https://github.com/ilkman/vikiatlas) httpx"
type Payload = dict[str, Any]
operation = ContextVar("operation", default="graph")


class Problem(Exception):
    def __init__(self, status: int, code: str, retry: int = 0):
        self.status, self.code, self.retry = status, code, retry


def retry_seconds(value: str | None) -> int:
    if not value:
        return 0
    try:
        if value.isascii() and value.isdigit():
            digits = value.lstrip("0") or "0"
            return int(digits) if len(digits) <= 10 else 86400
        delta = parsedate_to_datetime(value) - datetime.now(UTC)
        return max(0, math.ceil(delta.total_seconds()))
    except TypeError, ValueError, OverflowError:
        return 0


class Window:
    def __init__(self, maximum: int):
        self.maximum = maximum
        self.calls: deque[tuple[float, str]] = deque()

    def prune(self) -> None:
        now = time.monotonic()
        while self.calls and self.calls[0][0] <= now - 60:
            self.calls.popleft()

    def take(self, name: str) -> None:
        self.prune()
        # Reserve ten slots per other operation, sharing the remaining capacity.
        used = [op for _, op in self.calls]
        reserve = sum(
            max(0, min(self.maximum // 3, 10) - used.count(op))
            for op in ("search", "graph", "discover")
            if op != name
        )
        # Radar and article research both spend shared capacity, each with a separate cap.
        capped = name in ("radar", "article") and used.count(name) >= max(1, self.maximum // 4)
        if capped or len(self.calls) >= max(1, self.maximum - reserve):
            first = next(t for t, op in self.calls if not capped or op == name)
            raise Problem(429, "busy", max(1, math.ceil(60 - (time.monotonic() - first))))
        self.calls.append((time.monotonic(), name))


class MediaWiki:
    def __init__(self, client: httpx.AsyncClient):
        self.client = client
        self.inbound = Window(180)
        self.outbound = Window(90)
        self.cooldown = 0.0
        self.gate = asyncio.Lock()
        self.pending: dict[tuple, asyncio.Task[Payload]] = {}
        self.cache: OrderedDict[tuple, tuple[float, Payload]] = OrderedDict()

    async def close(self) -> None:
        pending = list(self.pending.values())
        for task in pending:
            task.cancel()
        await asyncio.gather(*pending, return_exceptions=True)

    async def cached(self, key: tuple, ttl: int, load: Callable[[], Awaitable[Payload]]) -> Payload:
        self.inbound.take(key[0])
        for k, (expiry, _) in list(self.cache.items()):
            if expiry <= time.monotonic():
                del self.cache[k]
        if key in self.cache:
            self.cache.move_to_end(key)
            return self.cache[key][1]
        if key in self.pending:
            return await asyncio.shield(self.pending[key])
        limit = 3 if key[0] in ("radar", "article") else 5
        if len(self.pending) >= 8 or sum(k[0] == key[0] for k in self.pending) >= limit:
            raise Problem(429, "busy", 5)
        task = asyncio.create_task(self._load(key, ttl, load))
        self.pending[key] = task
        # A browser can leave before the shared request finishes.
        task.add_done_callback(lambda t: None if t.cancelled() else t.exception())
        return await asyncio.shield(task)

    async def _load(self, key: tuple, ttl: int, load: Callable[[], Awaitable[Payload]]) -> Payload:
        operation.set(key[0])
        try:
            async with asyncio.timeout(22):
                data = await load()
                if ttl:
                    self.cache[key] = (time.monotonic() + ttl, data)
                if len(self.cache) > 256:
                    self.cache.popitem(last=False)
                return data
        except TimeoutError as exc:
            raise Problem(504, "timeout") from exc
        finally:
            self.pending.pop(key, None)

    async def read(
        self, action: str = "query", *, project: str = "trwiki", **params: str | int
    ) -> Payload:
        url = WIKIDATA if action in ("wbgetentities", "wbgetclaims") else EDITIONS[project]
        query = {"action": action, "format": "json", "formatversion": 2, "maxlag": 5, **params}
        for attempt in range(3):
            # Serialize attempts, not entire graphs or backoff sleeps.
            async with self.gate:
                data, delay = await self._attempt(query, action, attempt, url)
            if data is not None:
                return data
            if delay > 5 or attempt == 2:
                raise Problem(503, "busy", delay)
            await asyncio.sleep(delay)
        raise AssertionError("unreachable")

    async def _attempt(
        self, query: Payload, action: str, attempt: int, url: str
    ) -> tuple[Payload | None, int]:
        remaining = self.cooldown - time.monotonic()
        if remaining > 0:
            raise Problem(503, "busy", math.ceil(remaining))
        self.outbound.take(operation.get())
        retry = 0
        try:
            self.client.cookies.clear()
            headers = {"User-Agent": USER_AGENT}
            if operation.get() == "article":
                headers["Accept-Encoding"] = "identity"
            async with self.client.stream(
                "GET",
                url,
                params=query,
                headers=headers,
                follow_redirects=False,
            ) as response:
                retry = retry_seconds(response.headers.get("retry-after"))
                if response.status_code == 200:
                    body = bytearray()
                    if (
                        operation.get() == "article"
                        and response.headers.get("content-encoding", "identity") != "identity"
                    ):
                        raise Problem(502, "upstream")
                    async for chunk in response.aiter_bytes(65536):
                        body.extend(chunk)
                        if (operation.get() in ("radar", "article") or url == WIKIDATA) and len(
                            body
                        ) > 1024 * 1024:
                            raise Problem(502, "upstream")
            if response.status_code == 200:
                data = json.loads(body)
                if not isinstance(data, dict):
                    raise Problem(502, "upstream")
                code = data.get("error", {}).get("code")
                if "warnings" in data:
                    raise Problem(502, "upstream")
                if not code and (
                    action in data
                    or (action == "wbgetentities" and "entities" in data)
                    or (action == "wbgetclaims" and "claims" in data)
                    or (query.get("generator") and data.get("batchcomplete") is True)
                ):
                    return data, 0
                if code in {"missingtitle", "invalidtitle", "nosuchrevid"}:
                    raise Problem(404, "missing")
                if code not in {"maxlag", "ratelimited", "readonly"}:
                    raise Problem(502, "upstream")
                retry = max(5, retry)
            elif response.status_code not in {429, 500, 502, 503, 504}:
                raise Problem(502, "upstream")
            elif response.status_code in {429, 503}:
                retry = max(5, retry)
        except httpx.TransportError:
            pass
        except (httpx.DecodingError, ValueError, TypeError, RecursionError, AttributeError) as exc:
            raise Problem(502, "upstream") from exc

        delay = max(retry, 2**attempt)
        if retry:
            self.cooldown = time.monotonic() + delay
        return None, delay
