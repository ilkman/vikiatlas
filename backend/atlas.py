"""Public response contracts and bounded trwiki discovery."""

import re
import unicodedata
from collections.abc import Awaitable
from datetime import UTC, datetime
from typing import Literal, Protocol, Self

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
