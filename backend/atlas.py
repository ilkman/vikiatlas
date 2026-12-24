"""Public response contracts and bounded trwiki discovery."""

import unicodedata
from collections.abc import Awaitable
from datetime import UTC, datetime
from typing import Literal, Self

from pydantic import BaseModel, Field, model_validator

from .mediawiki import MediaWiki, Payload, Problem

PAGE = 8
LAST_OFFSET = 72
MAX_NEIGHBORS = 24


class Article(BaseModel):
    id: int = Field(gt=0)
    title: str = Field(min_length=1, max_length=255)


class Search(BaseModel):
    hits: list[Article] = Field(max_length=PAGE)
    next_offset: int | None
    fetched_at: datetime
    project: Literal["trwiki"]


class Graph(BaseModel):
    center: Article
    revision: int = Field(gt=0)
    extract: str
    nodes: list[Article] = Field(min_length=1, max_length=MAX_NEIGHBORS + 1)
    edges: list[tuple[int, int]] = Field(max_length=MAX_NEIGHBORS * (MAX_NEIGHBORS + 1))
    fetched_at: datetime
    project: Literal["trwiki"]
    partial: bool

    @model_validator(mode="after")
    def verify_relationships(self) -> Self:
        ids = {node.id for node in self.nodes}
        if self.center not in self.nodes or len(ids) != len(self.nodes):
            raise ValueError("Missing center or duplicate article")
        edges = set(self.edges)
        if len(edges) != len(self.edges) or any(
            a == b or a not in ids or b not in ids for a, b in edges
        ):
            raise ValueError("Invalid directed link")
        center = self.center.id
        if any((n, center) not in edges and (center, n) not in edges for n in ids - {center}):
            raise ValueError("Neighbor is not connected to the center")
        return self


async def checked(schema: type[BaseModel], request: Awaitable[Payload]) -> Payload:
    """Translate malformed third-party responses before they can enter the cache."""
    try:
        return schema.model_validate(await request, strict=True).model_dump()
    except (KeyError, TypeError, IndexError, AttributeError, ValueError) as exc:
        raise Problem(502, "upstream") from exc


def normalize(value: str) -> str:
    if any(ord(c) < 32 or c in "|#<>[]{}\u007f" for c in value):
        raise Problem(422, "invalid")
    title = unicodedata.normalize("NFC", value.replace("_", " ")).strip()
    if title.startswith(("i", "ı")):
        title = ("İ" if title[0] == "i" else "I") + title[1:]
    if not title or len(title.encode()) > 255:
        raise Problem(422, "invalid")
    return title


def article(page: Payload) -> dict:
    return {"id": page["pageid"], "title": page["title"]}


async def search(wiki: MediaWiki, term: str, offset: int) -> Payload:
    result = await wiki.read(
        list="prefixsearch", pssearch=term, psnamespace=0, pslimit=PAGE + 1, psoffset=offset
    )
    hits = result["query"]["prefixsearch"]
    more = len(hits) > PAGE and offset < LAST_OFFSET
    return {
        "hits": [article(p) for p in hits[:PAGE] if p["ns"] == 0],
        "next_offset": offset + PAGE if more else None,
        "project": "trwiki",
        "fetched_at": datetime.now(UTC),
    }


def sample(lead: list[Payload], incoming: list[Payload], center: str) -> list[str]:
    # Spread the lead sample across the sort order. Short labels fit the small atlas.
    outgoing = list(
        dict.fromkeys(
            p["title"] for p in lead if p["ns"] == 0 and p.get("exists") and p["title"] != center
        )
    )
    inbound = [p["title"] for p in incoming if p["ns"] == 0 and p["title"] != center]
    short = [name for name in outgoing if len(name) <= 19 and name[0].isalpha()]
    n = min(len(short), MAX_NEIGHBORS - min(7, len(inbound)))
    spread = [short[round((i + 0.5) * len(short) / n - 0.5)] for i in range(n)]
    candidates = dict.fromkeys(spread + inbound[:7] + short + outgoing + inbound)
    chosen = []
    size = len(center.encode())
    for candidate in candidates:
        # Both titles and pltitles are sent in the URL. Bound percent-encoded size.
        extra = 1 + len(candidate.encode())
        if size + extra <= 1100:
            chosen.append(candidate)
            size += extra
        if len(chosen) == MAX_NEIGHBORS:
            break
    return chosen


async def graph(wiki: MediaWiki, title: str) -> Payload:
    result = await wiki.read(
        titles=title,
        redirects=1,
        prop="info|extracts|linkshere",
        exintro=1,
        explaintext=1,
        exchars=310,
        lhnamespace=0,
        lhshow="!redirect",
        lhlimit=MAX_NEIGHBORS,
    )
    pages = result["query"].get("pages", [])
    if not pages and "interwiki" not in result["query"]:
        raise Problem(502, "upstream")
    if not pages or pages[0]["ns"] != 0 or "pageid" not in pages[0]:
        raise Problem(404, "missing")
    root = pages[0]
    lead = await wiki.read(action="parse", oldid=root["lastrevid"], section=0, prop="links")
    titles = sample(lead["parse"]["links"], root.get("linkshere", []), root["title"])
    names = {root["title"]: root["pageid"]}
    edges: set[tuple[int, int]] = set()
    partial = False
    if titles:
        # Verify directions and peer links in one batch. Never infer reverse edges.
        selected = "|".join([root["title"], *titles])
        # 25 titles have at most 625 directed pairs, including self-links.
        rows = []
        cursor = {}
        for _ in range(2):
            batch = await wiki.read(
                titles=selected,
                prop="links",
                pltitles=selected,
                plnamespace=0,
                pllimit=500,
                **cursor,
            )
            rows.extend(batch["query"]["pages"])
            cursor = batch.get("continue", {})
            if not cursor:
                break
            if set(cursor) != {"continue", "plcontinue"}:
                raise Problem(502, "upstream")
        partial = bool(cursor)
        valid = [p for p in rows if p["ns"] == 0 and "pageid" in p]
        if not any(p["pageid"] == root["pageid"] and p["title"] == root["title"] for p in valid):
            raise Problem(502, "upstream")
        # A move during pagination must not associate one title with two pages.
        for page in valid:
            name, pid = page["title"], page["pageid"]
            if name not in titles and name != root["title"]:
                raise Problem(502, "upstream")
            if names.setdefault(name, pid) != pid:
                raise Problem(502, "upstream")
        if len(set(names.values())) != len(names):
            raise Problem(502, "upstream")
        for page in valid:
            for link in page.get("links", []):
                target = names.get(link["title"])
                if target and target != page["pageid"]:
                    edges.add((page["pageid"], target))

    rid = root["pageid"]
    neighbors = {other for pair in edges if rid in pair for other in pair if other != rid}
    keep = neighbors | {rid}
    return {
        "center": article(root),
        "revision": root["lastrevid"],
        "extract": root.get("extract", ""),
        "nodes": [article(root)]
        + [{"id": names[t], "title": t} for t in titles if names.get(t) in neighbors],
        "edges": sorted((a, b) for a, b in edges if a in keep and b in keep),
        "project": "trwiki",
        "fetched_at": datetime.now(UTC),
        "partial": partial,
    }
