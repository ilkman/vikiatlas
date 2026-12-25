"""Public response contracts and bounded trwiki discovery."""

import asyncio
import re
import unicodedata
from collections.abc import Awaitable
from datetime import UTC, datetime, timedelta
from typing import Annotated, Literal, Protocol, Self

from pydantic import BaseModel, Field, model_validator

from .mediawiki import MediaWiki, Payload, Problem
from .references import IDENTIFIER, MAX_REFS, MAX_SECTIONS, bounded_markup, inspect_source

PAGE = 8
LAST_OFFSET = 72
MAX_NEIGHBORS = 24
NETWORK_MAX_ID = 20_000_000


class MapQuery(BaseModel):
    """Continuation is tied to a particular snapshot, never to a moving index."""

    view: Literal["overview", "group", "sparse", "category", "article", "search", "path"] = (
        "overview"
    )
    id: int = Field(default=0, ge=0, le=NETWORK_MAX_ID)
    target: int = Field(default=0, ge=0, le=NETWORK_MAX_ID)
    q: str = Field(default="", max_length=255)
    direction: Literal["all", "incoming", "outgoing", "mutual"] = "all"
    after: int = Field(default=0, ge=0, le=NETWORK_MAX_ID)
    limit: int = Field(default=24, ge=1, le=48)
    version: str | None = Field(default=None, pattern=r"^[a-f0-9]{64}$")

    @model_validator(mode="after")
    def consistent(self) -> Self:
        if (
            self.after
            and not self.version
            or self.view == "search"
            and (not self.q or self.after > 240)
            or self.view in ("category", "article", "path")
            and not self.id
            or self.view == "path"
            and not self.target
        ):
            raise ValueError("Invalid snapshot request")
        return self


class Article(BaseModel):
    id: int = Field(gt=0)
    title: str = Field(min_length=1, max_length=255)


type Total = Annotated[int, Field(ge=0, lt=2**53)]
type Digest = Annotated[str, Field(pattern=r"^[a-f0-9]{64}$")]


class Region(BaseModel):
    id: Total
    title: str | None = Field(max_length=255)
    size: Total


class Baseline(BaseModel):
    project: Literal["trwiki"]
    method: Literal[1]
    date: str = Field(pattern=r"^[0-9]{8}$")
    acquired: datetime
    version: Digest
    checksum: Digest
    partial: Literal[True]
    articles: Total
    links: Total
    groups: list[Region] = Field(min_length=1, max_length=13)
    matrix: list[list[Total]] = Field(max_length=13)
    counts: dict[
        Literal[
            "rows",
            "other_source",
            "other_target",
            "unmatched",
            "unknown_id",
            "eligible",
            "excluded_source",
            "self",
            "unresolved_redirect",
        ],
        Total,
    ]
    sources: dict[
        Literal["page", "pagelinks", "linktarget", "redirect", "categorylinks", "page_props"],
        Annotated[str, Field(pattern=r"^[a-f0-9]{40}$")],
    ]

    @model_validator(mode="after")
    def totals(self) -> Self:
        n = len(self.groups)
        if (
            len(self.matrix) != n
            or any(len(row) != n for row in self.matrix)
            or sum(map(sum, self.matrix)) != self.links
            or len({g.id for g in self.groups}) != n
            or sum(g.size for g in self.groups) != self.articles
            or self.acquired.utcoffset() != timedelta(0)
        ):
            raise ValueError("Invalid snapshot totals")
        return self


class NetworkPage(Article):
    revision: int = Field(gt=0, lt=2**53)
    item: str | None = Field(pattern=r"^Q[1-9][0-9]{0,18}$")
    incoming: Total
    outgoing: Total
    unmatched: Total
    hub: Total
    matched: str | None = Field(default=None, max_length=255)
    kind: Literal["incoming", "outgoing", "mutual"] | None = None
    outVia: str | None = Field(default=None, max_length=255)
    inVia: str | None = Field(default=None, max_length=255)


class Coordinates(BaseModel):
    x: int = Field(ge=0, lt=1500000)
    y: int = Field(ge=0, lt=1000000)
    zone: Total
    sector: Total
    external: Total
    peer: Total


class CategoryEvidence(Article):
    members: int = Field(ge=5, le=NETWORK_MAX_ID)
    total: int = Field(ge=5, le=NETWORK_MAX_ID)
    item: str | None = Field(pattern=r"^Q[1-9][0-9]{0,18}$")


class Landmark(Coordinates, Article):
    size: Total
    evidence: list[CategoryEvidence] | None = Field(default=None, max_length=3)

    @model_validator(mode="after")
    def support(self) -> Self:
        rows = self.evidence or []
        if len({r.id for r in rows}) != len(rows) or any(
            r.members > min(self.size, r.total) for r in rows
        ):
            raise ValueError("Inconsistent category counts")
        return self


class Landscape(BaseModel):
    method: Literal[1, 2]
    version: Digest
    digest: Digest
    zones: Total
    sectors: Total
    singles: Total
    groups: list[Landmark] = Field(max_length=64)
    centers: list[tuple[Total, Total]] | None = Field(default=None, max_length=64)
    flows: list[tuple[Total, Total, Total]] = Field(max_length=96)
    places: dict[int, Coordinates] = Field(max_length=49)


class TileQuery(BaseModel):
    version: Digest
    digest: Digest
    z: int = Field(ge=0, le=6)
    x: int = Field(ge=0, le=63)
    y: int = Field(ge=0, le=63)

    @model_validator(mode="after")
    def bounds(self) -> Self:
        if max(self.x, self.y) >= 1 << self.z:
            raise ValueError("Outside map")
        return self


class TileResult(BaseModel):
    version: Digest
    digest: Digest
    regions: list[Landmark] = Field(max_length=256)
    # Page, position, community, region, in, out, cross-community out, example target, title.
    points: list[
        tuple[
            Total,
            Total,
            Total,
            Total,
            Total,
            Total,
            Total,
            Total,
            Total,
            Annotated[str, Field(min_length=1, max_length=255)],
        ]
    ] = Field(max_length=4800)


class NetworkResult(BaseModel):
    meta: Baseline
    layout: Landscape | None = None
    items: list[NetworkPage] = Field(default_factory=list, max_length=48)
    center: NetworkPage | None = None
    target: NetworkPage | None = None
    status: Literal["limited", "found", "disconnected"] | None = None
    next: Total | None = None
    clipped: bool = False
    label: str | None = Field(default=None, max_length=255)
    categories: list[Article] = Field(default_factory=list, max_length=12)
    more_categories: bool = False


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
    redirected_from: str | None = None
    lead_ids: list[int] | None = None
    excluded_redirects: int = Field(default=0, ge=0, le=MAX_NEIGHBORS)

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
        if self.lead_ids is not None and any((center, n) not in edges for n in self.lead_ids):
            raise ValueError("No direct evidence for lead link")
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
    # Keep authored order, including multiword titles. Reserve space for inbound discovery.
    outgoing = list(
        dict.fromkeys(
            p["title"]
            for p in lead
            if p["ns"] == 0 and p.get("exists") is True and p["title"] != center
        )
    )
    inbound = [p["title"] for p in incoming if p["ns"] == 0 and p["title"] != center]
    candidates = dict.fromkeys(outgoing[:17] + inbound[:7] + outgoing + inbound)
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


def main_page(result: Payload) -> Payload:
    pages = result["query"].get("pages", [])
    if not pages and "interwiki" not in result["query"]:
        raise Problem(502, "upstream")
    if not pages or pages[0]["ns"] != 0 or "pageid" not in pages[0] or pages[0].get("redirect"):
        raise Problem(404, "missing")
    return pages[0]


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
    root = main_page(result)
    lead = await explicit_links(wiki, root, lead_only=True)
    lead_names = {p["title"] for p in lead if p.get("exists") is True}
    incoming = root.get("linkshere", [])
    inbound_ids = {p["title"]: p["pageid"] for p in incoming}
    titles = sample(lead, incoming, root["title"])
    names = {root["title"]: root["pageid"]}
    edges: set[tuple[int, int]] = set()
    partial = False
    redirects: set[str] = set()
    if titles:
        # Verify directions and peer links in one batch. Never infer reverse edges.
        selected = "|".join([root["title"], *titles])
        # 25 titles have at most 625 directed pairs, including self-links.
        rows = []
        cursor = {}
        for _ in range(2):
            batch = await wiki.read(
                titles=selected,
                prop="info|links",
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
        partial = bool(cursor) or batch.get("batchcomplete") is not True
        observations = {}
        for p in rows:
            identity = (p.get("pageid"), p.get("lastrevid"), p.get("missing"), p.get("redirect"))
            if observations.setdefault(p["title"], identity) != identity or (
                p.get("missing") and "pageid" in p
            ):
                raise Problem(502, "upstream")
        if set(observations) != {root["title"], *titles}:
            partial = True
        redirects = {p["title"] for p in rows if p.get("redirect")}
        valid = [p for p in rows if p["ns"] == 0 and "pageid" in p and not p.get("redirect")]
        if not any(p["pageid"] == root["pageid"] and p["title"] == root["title"] for p in valid):
            raise Problem(502, "upstream")
        # A move during pagination must not associate one title with two pages.
        for page in valid:
            name, pid = page["title"], page["pageid"]
            if name in redirects or inbound_ids.get(name, pid) != pid:
                raise Problem(502, "upstream")
            if pid == root["pageid"] and page["lastrevid"] != root["lastrevid"]:
                raise Problem(502, "upstream")
            if name not in titles and name != root["title"]:
                raise Problem(502, "upstream")
            if names.setdefault(name, pid) != pid:
                raise Problem(502, "upstream")
        if len(set(names.values())) != len(names):
            raise Problem(502, "upstream")
        for page in valid:
            for link in page.get("links", []):
                target = names.get(link["title"])
                if link.get("ns", 0) == 0 and target and target != page["pageid"]:
                    edges.add((page["pageid"], target))

    rid = root["pageid"]
    neighbors = {other for pair in edges if rid in pair for other in pair if other != rid}
    keep = neighbors | {rid}
    return {
        "center": article(root),
        "redirected_from": title if result["query"].get("redirects") else None,
        "lead_ids": [names[t] for t in titles if t in lead_names and (rid, names.get(t)) in edges],
        "excluded_redirects": len(redirects),
        "revision": root["lastrevid"],
        "extract": root.get("extract", ""),
        "nodes": [article(root)]
        + [{"id": names[t], "title": t} for t in titles if names.get(t) in neighbors],
        "edges": sorted((a, b) for a, b in edges if a in keep and b in keep),
        "project": "trwiki",
        "fetched_at": datetime.now(UTC),
        "partial": partial,
    }


# Prefilter only. Both MediaWiki's parser and current link table must agree.
TOKENS = re.compile(
    r"<!--|-->|</?(?:ref|nowiki|pre|syntaxhighlight|math)\b[^<>]{0,1024}>"
    r"|\{\{|\}\}|\{\||\|\}|\[\[([^\[\]|\n#]{1,256})(?=[|#]|\]\])",
    re.IGNORECASE,
)


def authored_titles(text: str) -> list[str]:
    depth = 0
    skip = ""
    names: dict[str, None] = {}
    for match in TOKENS.finditer(text):
        token = match[0]
        if skip:
            if token.lower() == skip:
                skip = ""
        elif token == "<!--":
            skip = "-->"
        elif token.startswith("<") and not token.startswith("</") and not token.endswith("/>"):
            skip = "</" + token[1:-1].split()[0].lower() + ">"
        elif token in ("{{", "{|"):
            depth += 1
        elif token in ("}}", "|}"):
            depth = max(0, depth - 1)
        elif depth == 0 and match[1]:
            name = unicodedata.normalize("NFC", " ".join(match[1].replace("_", " ").split()))
            if name and len(name.encode()) <= 255:
                initial = "İ" if name[0] == "i" else name[0].upper()
                names[initial + name[1:]] = None
    return list(names)


async def explicit_links(wiki: MediaWiki, page: Payload, *, lead_only: bool) -> list[Payload]:
    result = await wiki.read(
        action="parse",
        oldid=page["lastrevid"],
        prop="links|wikitext|revid",
        **({"section": 0} if lead_only else {}),
    )
    parsed = result["parse"]
    if parsed["pageid"] != page["pageid"] or parsed["revid"] != page["lastrevid"]:
        raise Problem(502, "upstream")
    links = {p["title"]: p for p in parsed["links"] if p["ns"] == 0}
    return [links[t] for t in authored_titles(parsed["wikitext"]) if t in links]


type Task = Literal["citations", "inline", "cleanup", "orphan", "uncategorized", "red"]
type Scope = Literal["all", "topic", "category"]
TAGS = {
    "citations": "Ek kaynak gerekli",
    "inline": "Kaynak belirt",
    "cleanup": "Düzenle",
    "orphan": "Öksüz",
}
BATCH = 12
LAST_BATCH = 72


class Evidence(BaseModel):
    # For red links page and revision refer to the referring article.
    page: Article
    revision: int = Field(gt=0)
    target: str | None = Field(default=None, min_length=1, max_length=255)


class Discovery(BaseModel):
    project: Literal["trwiki"]
    kind: Task
    scope: Scope
    q: str
    source: str
    items: list[Evidence] = Field(max_length=BATCH)
    fetched_at: datetime
    next_offset: int | None = Field(ge=BATCH, le=LAST_BATCH, multiple_of=BATCH)
    partial: bool

    @model_validator(mode="after")
    def verify_evidence(self) -> Self:
        keys = set()
        for item in self.items:
            if (self.kind == "red") != (item.target is not None):
                raise ValueError("Wrong target type")
            key = item.target or item.page.id
            if key in keys:
                raise ValueError("Duplicate evidence")
            keys.add(key)
        return self


def selection(kind: Task, scope: Scope, q: str, offset: int) -> str:
    if kind == "red":
        if scope != "all" or offset:
            raise Problem(422, "invalid")
        return normalize(q)
    if scope == "all":
        if q:
            raise Problem(422, "invalid")
        return ""
    term = normalize(q)
    if kind == "uncategorized" or not re.fullmatch(r"[\w .,'’()\-]{1,100}", term):
        raise Problem(422, "invalid")
    return term[:1].upper() + term[1:]


class DiscoveryProvider(Protocol):
    async def discover(self, kind: Task, scope: Scope, q: str, offset: int) -> Payload: ...


class ActionDiscovery:
    def __init__(self, wiki: MediaWiki):
        self.wiki = wiki

    async def discover(self, kind: Task, scope: Scope, q: str, offset: int) -> Payload:
        if kind == "red":
            data = await self.red_links(q)
        else:
            data = await self.maintenance(kind, scope, q, offset)
        return {
            "kind": kind,
            "scope": scope,
            "q": q,
            "project": "trwiki",
            "fetched_at": datetime.now(UTC),
            **data,
        }

    async def maintenance(self, kind: Task, scope: Scope, q: str, offset: int) -> Payload:
        args: Payload = {"prop": "info|pageprops", "ppprop": "disambiguation"}
        category = "Kategori:" + q
        if kind == "uncategorized":
            source = "Special:UncategorizedPages"
            args.update(
                generator="querypage",
                gqppage="Uncategorizedpages",
                gqplimit=BATCH,
                gqpoffset=offset,
                clshow="!hidden",
                cllimit=500,
            )
            args["prop"] += "|categories"
            cursor = "gqpoffset"
        else:
            tag = TAGS[kind]
            source = "Şablon:" + tag
            phrase = {"all": "", "topic": f'"{q}" ', "category": f'incategory:"{q}" '}[scope]
            args.update(
                generator="search",
                gsrsearch=phrase + f'hastemplate:"{tag}"',
                gsrnamespace=0,
                gsrlimit=BATCH,
                gsroffset=offset,
                tltemplates=source,
                tllimit=50,
            )
            args["prop"] += "|templates"
            cursor = "gsroffset"
            if scope == "category":
                args["prop"] += "|categories"
                args.update(clcategories=category, cllimit=50)
            if kind == "orphan":
                args["prop"] += "|linkshere"
                args.update(lhnamespace=0, lhshow="!redirect", lhlimit=500)
        response = await self.wiki.read(**args)
        pages = response.get("query", {"pages": []})["pages"]
        more = response.get("continue", {})
        # Never interpret a truncated set of backlinks or categories as empty.
        partial = response.get("batchcomplete") is not True or bool(
            set(more) - {"continue", cursor}
        )
        next_offset = more.get(cursor)
        if next_offset is not None and next_offset != offset + BATCH:
            raise Problem(502, "upstream")
        items = []
        for p in sorted(pages, key=lambda p: p.get("index", 0)):
            if any(
                not isinstance(p.get(k, []), list) for k in ("categories", "templates", "linkshere")
            ):
                raise Problem(502, "upstream")
            if (
                p["ns"] != 0
                or p.get("missing")
                or p.get("redirect")
                or "disambiguation" in p.get("pageprops", {})
            ):
                continue
            if kind == "uncategorized":
                if partial or p.get("categories"):
                    continue
            else:
                if not any(t["ns"] == 10 and t["title"] == source for t in p.get("templates", [])):
                    continue
                if scope == "category" and not any(
                    c["ns"] == 14 and c["title"] == category for c in p.get("categories", [])
                ):
                    continue
                if kind == "orphan" and (partial or p.get("linkshere")):
                    continue
            items.append({"page": article(p), "revision": p["lastrevid"]})
        return {
            "source": source,
            "items": items,
            "partial": partial,
            "next_offset": next_offset if offset < LAST_BATCH else None,
        }

    async def red_links(self, title: str) -> Payload:
        root = main_page(
            await self.wiki.read(
                titles=title, redirects=1, prop="info|pageprops", ppprop="disambiguation"
            )
        )
        if "disambiguation" in root.get("pageprops", {}):
            raise Problem(422, "invalid")
        if root["length"] > 512_000:
            raise Problem(422, "large")
        links = await explicit_links(self.wiki, root, lead_only=False)
        possible = [p["title"] for p in links if p.get("exists") is False]
        targets = []
        size = len(root["title"].encode())
        for name in possible:
            size += 1 + len(name.encode())
            if len(targets) >= BATCH or size > 1100:
                break
            targets.append(name)
        items = []
        partial = len(possible) > len(targets)
        if targets:
            # Even a broken redirect is an existing title. Never follow one here.
            batch = await self.wiki.read(
                titles="|".join([root["title"], *targets]),
                prop="info|links",
                pltitles="|".join(targets),
                plnamespace=0,
                pllimit=500,
            )
            rows = batch["query"]["pages"]
            if len({p["title"] for p in rows}) != len(rows):
                raise Problem(502, "upstream")
            if {p["title"] for p in rows} != {root["title"], *targets}:
                partial = True
            ref = next((p for p in rows if p.get("pageid") == root["pageid"]), None)
            if (
                not ref
                or ref["title"] != root["title"]
                or ref["lastrevid"] != root["lastrevid"]
                or ref["ns"] != 0
                or ref.get("redirect")
                or batch.get("batchcomplete") is not True
                or "continue" in batch
            ):
                raise Problem(502, "upstream")
            linked = {p["title"] for p in ref.get("links", []) if p["ns"] == 0}
            missing = {
                p["title"]
                for p in rows
                if p["ns"] == 0
                and p.get("missing") is True
                and "pageid" not in p
                and not p.get("invalid")
            }
            items = [
                {"page": article(root), "revision": root["lastrevid"], "target": name}
                for name in targets
                if name in linked and name in missing
            ]
        return {
            "source": root["title"],
            "items": items,
            "next_offset": None,
            "partial": partial,
        }


# VikiRadar uses the wiki's recent change identity across both revisions and public logs.
RADAR_PAGE = 100
RADAR_NAMESPACES = (0, 1, 4, 10, 14)
LOG_ACTIONS = {
    ("delete", "delete"): "delete",
    ("delete", "restore"): "restore",
    ("move", "move"): "move",
    ("move", "move_redir"): "move",
    ("protect", "protect"): "protect",
    ("protect", "modify"): "modify",
    ("protect", "unprotect"): "unprotect",
}
type EventKind = Literal[
    "edit", "new", "delete", "restore", "move", "protect", "modify", "unprotect"
]
MAX_ID = 2**53 - 1


class Change(BaseModel):
    rcid: int = Field(gt=0, le=MAX_ID)
    kind: EventKind
    ns: int
    title: str = Field(min_length=1, max_length=512)
    page: int | None = Field(default=None, gt=0, le=MAX_ID)
    timestamp: datetime
    bot: bool
    log: int | None = Field(default=None, gt=0, le=MAX_ID)
    revision: int | None = Field(default=None, gt=0, le=MAX_ID)
    parent: int | None = Field(default=None, gt=0, le=MAX_ID)
    minor: bool | None = None
    redirect: bool | None = None
    before: int | None = Field(default=None, ge=0, le=MAX_ID)
    after: int | None = Field(default=None, ge=0, le=MAX_ID)


class Activity(BaseModel):
    project: Literal["trwiki"]
    start: datetime
    end: datetime
    fetched_at: datetime
    partial: bool
    items: list[Change] = Field(max_length=2 * RADAR_PAGE)


class Inspection(BaseModel):
    project: Literal["trwiki"]
    rcid: int
    revision: int
    parent: int | None
    timestamp: datetime
    previous_at: datetime | None
    fetched_at: datetime
    comment: str | None = Field(max_length=500)
    removed: str | None = Field(max_length=320)
    added: str | None = Field(max_length=320)


def hidden(record: Payload) -> bool:
    return any(key.endswith(("hidden", "suppressed")) for key in record)


def utc_instant(value: str) -> datetime:
    if not value.endswith("Z"):
        raise ValueError
    return datetime.fromisoformat(value)


def number(row: Payload, key: str, minimum: int = 0) -> int:
    value = row[key]
    if type(value) is not int or not minimum <= value <= MAX_ID:
        raise ValueError
    return value


def visible_hash(row: Payload) -> bool:
    return isinstance(row.get("sha1"), str) and bool(row["sha1"].strip())


def change(row: Payload) -> Change | None:
    kind = row["type"]
    fields = {}
    if kind == "log":
        kind = LOG_ACTIONS.get((row["logtype"], row["logaction"]))
        if kind is None:
            return None
        fields["log"] = number(row, "logid", 1)
    elif kind in ("edit", "new"):
        if not visible_hash(row) or not row["pageid"] or not row["revid"]:
            raise ValueError
        if (number(row, "old_revid") == 0) != (kind == "new") or row["old_revid"] == row["revid"]:
            raise ValueError
        if row["minor"] is None or row["redirect"] is None:
            raise ValueError
        fields.update(
            revision=row["revid"],
            parent=row["old_revid"] or None,
            minor=row["minor"],
            redirect=row["redirect"],
            before=number(row, "oldlen"),
            after=number(row, "newlen"),
        )
    else:
        raise ValueError
    if row["ns"] not in RADAR_NAMESPACES or not row["title"].strip():
        raise ValueError
    return Change.model_validate(
        dict(
            rcid=row["rcid"],
            kind=kind,
            ns=row["ns"],
            title=row["title"],
            page=number(row, "pageid") or None,
            timestamp=utc_instant(row["timestamp"]),
            bot=row["bot"],
            **fields,
        ),
        strict=True,
    )


async def activity(wiki: MediaWiki, end: datetime | None = None) -> Payload:
    """Replace the entire bounded sample on refresh, including visibility changes."""
    end = (end or datetime.now(UTC)).replace(microsecond=0)
    start = end - timedelta(minutes=15)
    seen: dict[int, Change] = {}
    excluded: set[int] = set()
    cursor = {}
    partial = False
    for _ in range(2):
        data = await wiki.read(
            list="recentchanges",
            rctype="edit|new|log",
            rcnamespace="|".join(map(str, RADAR_NAMESPACES)),
            rcstart=int(end.timestamp()),
            rcend=int(start.timestamp()),
            rclimit=RADAR_PAGE,
            rcprop="title|timestamp|ids|sizes|flags|loginfo|redirect|sha1",
            **cursor,
        )
        rows = data["query"]["recentchanges"]
        if not isinstance(rows, list) or len(rows) > RADAR_PAGE:
            raise ValueError
        for row in rows:
            if not isinstance(row, dict):
                raise ValueError
            # A hidden copy wins, even across a continuation boundary.
            if hidden(row) or IDENTIFIER.search(row["title"]):
                partial = True
                if "rcid" in row:
                    excluded.add(row["rcid"])
                    seen.pop(row["rcid"], None)
                continue
            item = change(row)
            if item is None or item.rcid in excluded:
                continue
            if not start <= item.timestamp <= end or seen.get(item.rcid, item) != item:
                raise ValueError
            seen[item.rcid] = item
        if "continue" not in data:
            if data.get("batchcomplete") is not True:
                raise ValueError
            break
        cursor = data["continue"]
        if set(cursor) != {"rccontinue", "continue"} or not all(
            isinstance(v, str) and 0 < len(v) <= 128 for v in cursor.values()
        ):
            raise ValueError
    else:
        partial = True
    return dict(
        project="trwiki",
        start=start,
        end=end,
        fetched_at=datetime.now(UTC),
        partial=partial,
        items=sorted(seen.values(), key=lambda event: (event.timestamp, event.rcid), reverse=True),
    )


def excerpt(value: str, limit: int) -> str | None:
    if IDENTIFIER.search(value):
        return None
    return value if len(value) <= limit else value[: limit - 1] + "…"


def changed_span(old: str, new: str) -> tuple[str | None, str | None]:
    """Trim shared ends in linear time. The middle may include unchanged context."""
    left = 0
    size = min(len(old), len(new))
    while left < size and old[left] == new[left]:
        left += 1
    right = 0
    while right < size - left and old[-right - 1] == new[-right - 1]:
        right += 1
    if IDENTIFIER.search(old) or IDENTIFIER.search(new):
        return None, None
    return tuple(excerpt(s[left : len(s) - right], 320) for s in (old, new))


async def inspect_revision(wiki: MediaWiki, event: Payload) -> Payload:
    """Check both visible revisions and their relationship in one uncached read."""
    current, parent = event["revision"], event["parent"]
    preview = bool(parent and event["before"] + event["after"] <= 65536)
    data = await wiki.read(
        prop="revisions",
        revids=f"{current}|{parent}" if parent else current,
        rvslots="main",
        rvprop="ids|timestamp|size|sha1|comment" + ("|content|contentmodel" if preview else ""),
    )
    query = data["query"]
    pages = query.get("pages", [])
    if (
        len(pages) != 1
        or "badrevids" in query
        or "continue" in data
        or not data.get("batchcomplete")
    ):
        raise Problem(404, "missing")
    page = pages[0]
    if (
        hidden(page)
        or "missing" in page
        or number(page, "pageid", 1) != event["page"]
        or number(page, "ns") != event["ns"]
        or page["title"] != event["title"]
    ):
        raise Problem(404, "missing")
    records = page.get("revisions", [])
    revisions = {number(rev, "revid", 1): rev for rev in records}
    expected = {current, parent} if parent else {current}
    if set(revisions) != expected or len(records) != len(expected):
        raise Problem(404, "missing")
    for rev in records:
        if hidden(rev) or not visible_hash(rev) or (preview and hidden(rev["slots"]["main"])):
            raise Problem(404, "missing")
    latest = revisions[current]
    stamp = utc_instant(latest["timestamp"])
    if (
        number(latest, "parentid") != (parent or 0)
        or stamp != event["timestamp"]
        or number(latest, "size") != event["after"]
        or (parent and number(revisions[parent], "size") != event["before"])
    ):
        raise Problem(404, "missing")
    removed = added = None
    if preview:
        slots = [revisions[n]["slots"]["main"] for n in (parent, current)]
        if all(slot["contentmodel"] == "wikitext" for slot in slots):
            texts = [slot["content"] for slot in slots]
            if sum(len(s.encode()) for s in texts) <= 65536:
                removed, added = changed_span(*texts)
    return dict(
        project="trwiki",
        rcid=event["rcid"],
        revision=current,
        parent=parent,
        timestamp=stamp,
        previous_at=utc_instant(revisions[parent]["timestamp"]) if parent else None,
        fetched_at=datetime.now(UTC),
        comment=excerpt(latest.get("comment", ""), 500) or None,
        added=added,
        removed=removed,
    )


# One current revision at a time. Never use an offline page as current evidence.
MAINTENANCE = (*TAGS.values(), "Kaynaksız", "Kategorisiz", "Taslak", "Güncelle", "Ölü bağlantı")
ASSESSMENTS = ("Seçkin madde", "Kaliteli madde")
TEMPLATE_FILTER = "|".join(f"Şablon:{name}" for name in MAINTENANCE + ASSESSMENTS)
type Edition = Literal["enwiki", "dewiki"]
type ItemId = Annotated[str, Field(pattern=r"^Q[1-9][0-9]{0,18}$")]
type Label = Annotated[str, Field(min_length=1, max_length=255)]
type Positive = Annotated[int, Field(gt=0, lt=2**53)]


class Section(BaseModel):
    title: str = Field(max_length=160)
    level: int = Field(ge=1, le=6)
    refs: Total


class Reference(BaseModel):
    section: Total
    template: Label | None = None
    title: Label | None = None
    date: Label | None = None
    doi: Label | None = None
    isbn: Label | None = None
    duplicate: Positive | None = None
    reuse: Positive | None = None
    call: bool = False
    archive: bool = False
    dead: bool = False
    missing_title: bool = False
    unchecked: bool = False


class Marker(BaseModel):
    template: Label
    spelling: Label
    section: Total


class TaggedPage(Article):
    revision: Positive
    tags: list[Label] = Field(max_length=len(MAINTENANCE) + len(ASSESSMENTS))


class ArticleReport(TaggedPage):
    project: Literal["trwiki", "enwiki", "dewiki"]
    item: ItemId | None
    fetched_at: datetime
    timestamp: datetime
    redirected_from: Label | None
    partial: bool
    markers: list[Marker] = Field(max_length=40)
    sections: list[Section] = Field(min_length=1, max_length=MAX_SECTIONS)
    section_count: Total
    references: list[Reference] = Field(max_length=MAX_REFS)
    ref_count: Total
    links: list[Label] = Field(max_length=24)
    images: list[Label] = Field(max_length=24)
    categories: list[Label] = Field(max_length=24)
    clipped: list[Literal["links", "images", "categories", "templates"]]


class Comparison(BaseModel):
    project: Literal["trwiki"]
    item: ItemId
    title: Label
    revision: Positive
    fetched_at: datetime
    edition: Edition
    sitelink: Label | None
    commons: Label | None
    images: list[Label] | None = Field(max_length=5)
    images_at: datetime | None
    other: ArticleReport | None


class Survey(BaseModel):
    project: Literal["trwiki"]
    fetched_at: datetime
    pages: list[TaggedPage] = Field(max_length=25)
    partial: bool


def template_tags(page: Payload) -> list[str]:
    names = {t["title"] for t in page.get("templates", []) if t["ns"] == 10}
    return [t for t in MAINTENANCE + ASSESSMENTS if "Şablon:" + t in names]


def eligible(page: Payload) -> bool:
    return (
        not hidden(page)
        and not {"missing", "invalid", "redirect"}.intersection(page)
        and page["ns"] == 0
        and "disambiguation" not in page.get("pageprops", {})
    )


async def survey(wiki: MediaWiki, ids: tuple[int, ...]) -> Payload:
    result = await wiki.read(
        prop="info|pageprops|templates|revisions",
        pageids="|".join(map(str, ids)),
        tltemplates=TEMPLATE_FILTER,
        tllimit=500,
        ppprop="disambiguation",
        rvprop="ids|sha1",
    )
    rows = []
    seen = set()
    for page in result["query"]["pages"]:
        if not eligible(page):
            continue
        key = number(page, "pageid", 1)
        if key not in ids or key in seen:
            raise ValueError
        seen.add(key)
        revisions = page.get("revisions", [])
        if len(revisions) != 1 or hidden(revisions[0]) or not visible_hash(revisions[0]):
            continue
        revision = number(page, "lastrevid", 1)
        if number(revisions[0], "revid", 1) != revision:
            continue
        rows.append(
            dict(
                **article(page),
                revision=revision,
                tags=[name for name in template_tags(page) if name in MAINTENANCE],
            )
        )
    return dict(
        project="trwiki",
        pages=rows,
        fetched_at=datetime.now(UTC),
        partial=len(rows) != len(ids) or "continue" in result or not result.get("batchcomplete"),
    )


def resolved_title(query: Payload, title: str) -> str:
    for key in ("normalized", "redirects"):
        for pair in query.get(key, []):
            if pair["from"] != title:
                raise ValueError
            title = pair["to"]
    return title


async def report(wiki: MediaWiki, title: str, project: str = "trwiki") -> Payload:
    tr = project == "trwiki"
    properties = "info|pageprops|categories|images|links|revisions"
    data = await wiki.read(
        project=project,
        titles=title,
        prop=properties + ("|templates" if tr else ""),
        ppprop="wikibase_item|disambiguation",
        clshow="!hidden",
        clprop="hidden",
        cllimit=24,
        imlimit=24,
        plnamespace=0,
        pllimit=24,
        rvslots="main",
        rvprop="ids|timestamp|size|sha1|content|contentmodel",
        **({"redirects": 1, "tltemplates": TEMPLATE_FILTER, "tllimit": 50} if tr else {}),
    )
    query = data["query"]
    page = main_page(data)
    if not eligible(page) or "badrevids" in query:
        raise Problem(404, "missing")
    if len(query["pages"]) != 1 or page["title"] != resolved_title(query, title):
        raise ValueError
    number(page, "pageid", 1)
    revision = number(page, "lastrevid", 1)
    revisions = page.get("revisions", [])
    if len(revisions) != 1 or hidden(revisions[0]) or not visible_hash(revisions[0]):
        raise Problem(404, "missing")
    rev = revisions[0]
    if number(rev, "revid", 1) != revision:
        raise ValueError
    slot = rev["slots"]["main"]
    if hidden(slot) or slot.get("contentmodel") != "wikitext":
        raise Problem(404, "missing")
    source = slot["content"]
    if len(source.encode()) != number(rev, "size"):
        raise ValueError
    if not bounded_markup(source):
        raise Problem(422, "large")
    tags = template_tags(page) if tr else []
    fetched = datetime.now(UTC)
    try:
        analysis = await asyncio.to_thread(inspect_source, source, tr, set(tags))
    except (RecursionError, RuntimeError) as exc:
        raise Problem(502, "upstream") from exc
    cursors = data.get("continue", {})
    if "tlcontinue" in cursors:
        analysis["partial"] = True
    clipped = [
        key
        for key, prefix in (
            ("links", "pl"),
            ("categories", "cl"),
            ("images", "im"),
            ("templates", "tl"),
        )
        if prefix + "continue" in cursors
    ]
    if set(cursors) - {"continue", "plcontinue", "clcontinue", "imcontinue", "tlcontinue"} or (
        not cursors and data.get("batchcomplete") is not True
    ):
        raise ValueError

    def titles(key: str, ns: int):
        return [
            r["title"]
            for r in page.get(key, [])
            if r["ns"] == ns and (key != "categories" or r.get("hidden") is False)
        ]

    return dict(
        **article(page),
        project=project,
        revision=revision,
        item=page.get("pageprops", {}).get("wikibase_item"),
        timestamp=utc_instant(rev["timestamp"]),
        fetched_at=fetched,
        redirected_from=title if query.get("redirects") else None,
        tags=tags,
        clipped=clipped,
        links=titles("links", 0),
        categories=titles("categories", 14),
        images=titles("images", 6),
        **analysis,
    )


async def compare(wiki: MediaWiki, item: str, edition: Edition) -> Payload:
    data = await wiki.read(
        action="wbgetentities",
        ids=item,
        props="info|sitelinks",
        sitefilter=f"trwiki|{edition}|commonswiki",
    )
    entity = data["entities"][item]
    if (
        entity.get("id") != item
        or entity.get("type") != "item"
        or "missing" in entity
        or hidden(entity)
    ):
        raise Problem(404, "missing")
    sites = entity["sitelinks"]
    for key, link in sites.items():
        if link["site"] != key or normalize(link["title"]) != link["title"]:
            raise ValueError
    fetched = datetime.now(UTC)
    title = sites["trwiki"]["title"]
    counterpart = sites.get(edition, {}).get("title")
    other = None
    if counterpart:
        try:
            other = await report(wiki, counterpart, edition)
        except Problem as exc:
            if exc.status not in (404, 422):
                raise
        if other and (other["title"] != counterpart or other["item"] != item):
            raise ValueError

    # This independent property read can fail without invalidating the sitelink join.
    images = None
    try:
        result = await wiki.read(action="wbgetclaims", entity=item, property="P18")
        images = []
        for claim in (result["claims"] or {}).get("P18", []):
            snak = claim["mainsnak"]
            if (
                claim["rank"] in ("normal", "preferred")
                and snak["property"] == "P18"
                and snak["datatype"] == "commonsMedia"
                and snak["snaktype"] == "value"
                and claim["id"].startswith(item + "$")
            ):
                images.append(snak["datavalue"]["value"])
            if len(images) == 5:
                break
    except Problem, KeyError, AttributeError, TypeError:
        images = None
    return dict(
        project="trwiki",
        title=title,
        item=item,
        revision=number(entity, "lastrevid", 1),
        fetched_at=fetched,
        edition=edition,
        sitelink=counterpart,
        other=other,
        commons=sites.get("commonswiki", {}).get("title"),
        images=images,
        images_at=datetime.now(UTC) if images is not None else None,
    )
