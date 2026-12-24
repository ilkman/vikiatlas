"""A process-wide budget for reads from one public MediaWiki origin."""

import asyncio
import math
import time
from collections import OrderedDict, deque
from collections.abc import Awaitable, Callable
from datetime import UTC, datetime
from email.utils import parsedate_to_datetime
from typing import Any

import httpx

API = "https://tr.wikipedia.org/w/api.php"
USER_AGENT = "VikiAtlas/0.1 (https://github.com/ilkman/vikiatlas) httpx"
type Payload = dict[str, Any]


class Problem(Exception):
    def __init__(self, status: int, code: str, retry: int = 0):
        self.status, self.code, self.retry = status, code, retry


def retry_seconds(value: str | None) -> int:
    if not value:
        return 0
    try:
        if value.isascii() and value.isdigit():
            return int(value)
        delta = parsedate_to_datetime(value) - datetime.now(UTC)
        return max(0, math.ceil(delta.total_seconds()))
    except TypeError, ValueError, OverflowError:
        return 0


class Window:
    def __init__(self, maximum: int):
        self.maximum = maximum
        self.calls: deque[float] = deque()

    def take(self) -> None:
        now = time.monotonic()
        while self.calls and self.calls[0] <= now - 60:
            self.calls.popleft()
        if len(self.calls) >= self.maximum:
            raise Problem(429, "busy", math.ceil(60 - (now - self.calls[0])))
        self.calls.append(now)


class MediaWiki:
    def __init__(self, client: httpx.AsyncClient):
        self.client = client
        self.inbound = Window(180)
        self.outbound = Window(90)
        self.cooldown = 0.0
        self.gate = asyncio.Lock()
        self.pending = 0
        self.cache: OrderedDict[tuple, tuple[float, Payload]] = OrderedDict()

    async def cached(self, key: tuple, ttl: int, load: Callable[[], Awaitable[Payload]]) -> Payload:
        self.inbound.take()
        # One loader at a time. Recheck after waiting so duplicate requests coalesce.
        for k, (expiry, _) in list(self.cache.items()):
            if expiry <= time.monotonic():
                del self.cache[k]
        if key in self.cache:
            self.cache.move_to_end(key)
            return self.cache[key][1]
        if self.pending >= 8:
            raise Problem(429, "busy", 5)
        self.pending += 1
        try:
            async with asyncio.timeout(22), self.gate:
                if key in self.cache and self.cache[key][0] > time.monotonic():
                    return self.cache[key][1]
                data = await load()
                self.cache[key] = (time.monotonic() + ttl, data)
                if len(self.cache) > 256:
                    self.cache.popitem(last=False)
                return data
        except TimeoutError as exc:
            raise Problem(504, "timeout") from exc
        finally:
            self.pending -= 1

    async def read(self, action: str = "query", **params: str | int) -> Payload:
        query = {"action": action, "format": "json", "formatversion": 2, "maxlag": 5, **params}
        for attempt in range(3):
            remaining = self.cooldown - time.monotonic()
            if remaining > 0:
                raise Problem(503, "busy", math.ceil(remaining))
            self.outbound.take()
            retry = 0
            try:
                response = await self.client.get(
                    API, params=query, headers={"User-Agent": USER_AGENT}
                )
                retry = retry_seconds(response.headers.get("retry-after"))
                if response.status_code == 200:
                    data = response.json()
                    if not isinstance(data, dict):
                        raise Problem(502, "upstream")
                    code = data.get("error", {}).get("code")
                    if not code and action in data:
                        return data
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
            except (ValueError, AttributeError) as exc:
                raise Problem(502, "upstream") from exc

            delay = max(retry, 2**attempt)
            if retry:
                self.cooldown = time.monotonic() + delay
            if delay > 5 or attempt == 2:
                raise Problem(503, "busy", delay)
            await asyncio.sleep(delay)
        raise AssertionError("unreachable")
