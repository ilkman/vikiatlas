"""Read bounded literal wikitext. Never expand templates or dereference source URLs."""

import re
from typing import Any

import mwparserfromhell as mw
from mwparserfromhell.nodes import Heading, Tag, Template

CITATIONS = {
    "Web kaynağı",
    "Webkaynağı",
    "Haber kaynağı",
    "Kitap kaynağı",
    "Dergi kaynağı",
    "Akademik dergi kaynağı",
    "Cite web",
    "Cite book",
    "Cite journal",
    "Cite news",
    "Citation",
    "Literatur",
    "Internetquelle",
}
ALIASES = {
    "Kaynak göster": "Kaynak belirt",
    "Kb": "Kaynak belirt",
    "Kaynak gerekli": "Kaynak belirt",
    "Kaynak yetersiz": "Ek kaynak gerekli",
    "Dead link": "Ölü bağlantı",
    "Kırık bağlantı": "Ölü bağlantı",
}
MAX_REFS = 100
MAX_SECTIONS = 60
IDENTIFIER = re.compile(r"~\d{4,}[-–]|(?:\d{1,3}\.){3}\d{1,3}|::|(?:[0-9a-f]{1,4}:){3}", re.I)


def bounded_markup(text: str) -> bool:
    """Conservatively reject extreme nesting and runs of unmatched delimiters."""
    if len(text.encode()) > 512000:
        return False
    # Angle brackets alone do not catch a long series of open, unterminated ref tags.
    open_refs = 0
    for tag in re.finditer(r"</?ref\b[^<>]*>", text, re.I):
        if tag[0].startswith("</"):
            open_refs = max(0, open_refs - 1)
        elif not tag[0].endswith("/>"):
            open_refs += 1
            if open_refs > 80:
                return False
    depth = {"{{": 0, "[[": 0, "<": 0}
    pairs = {"}}": "{{", "]]": "[[", ">": "<"}
    for i, match in enumerate(re.finditer(r"\{\{|\}\}|\[\[|\]\]|[<>]", text)):
        token = match[0]
        if token in pairs:
            opening = pairs[token]
            depth[opening] = max(0, depth[opening] - 1)
        else:
            depth[token] += 1
        if i >= 60000 or max(depth.values()) > 80:
            return False
    return True


def doi(raw: str) -> str | None:
    value = re.sub(r"^(?:doi:\s*|https?://(?:dx\.)?doi\.org/)", "", raw.strip(), flags=re.I)
    if len(value) <= 160 and re.fullmatch(r"10\.[0-9]{4,9}/[-._;()/:A-Za-z0-9]+", value):
        return value.lower()
    return None


def isbn(raw: str) -> str | None:
    """Compare ISBN-10 with the equivalent ISBN-13 after validating the check digit."""
    value = re.sub(r"[\s-]", "", raw).upper()
    if re.fullmatch(r"[0-9]{9}[0-9X]", value):
        if sum((10 - i) * (10 if c == "X" else int(c)) for i, c in enumerate(value)) % 11:
            return None
        value = "978" + value[:9]
    elif not re.fullmatch(r"97[89][0-9]{10}", value):
        return None
    digit = str(-sum(int(c) * (1 if i % 2 == 0 else 3) for i, c in enumerate(value[:12])) % 10)
    return value[:12] + digit if len(value) == 12 or digit == value[-1] else None


def template_name(node: Template, tr: bool) -> str:
    name = " ".join(str(node.name).replace("_", " ").split())
    if tr and name.startswith("i"):
        return "İ" + name[1:]
    return name[:1].upper() + name[1:]


def plain(value: str) -> str | None:
    # Do not echo URLs, complex markup, identifiers of editors or arbitrary excerpts.
    if (
        not value
        or len(value) > 160
        or IDENTIFIER.search(value)
        or re.search(r"[<>{}\[\]@\x00-\x1f]|://|www\.", value, re.I)
    ):
        return None
    return value


def metadata(node: Template, name: str) -> dict[str, Any]:
    params = [(str(p.name).strip(), str(p.value).strip()) for p in node.params]

    def field(*keys: str) -> str:
        # Conflicting aliases and repeated parameters are deliberately ambiguous.
        values = [v for k, v in params if k in keys]
        if len(values) > 1:
            raise ValueError
        return values[0] if values else ""

    try:
        title = field("başlık", "title", "Titel", "Başlık")
        date = field("tarih", "date", "yıl", "year", "Datum", "Jahr")
        d = field("doi", "DOI")
        i = field("isbn", "ISBN")
        archive = field(
            "arşivurl", "arşiv-url", "arşivbağlantısı", "archiveurl", "archive-url", "Archiv-URL"
        )
        normalized_doi, normalized_isbn = doi(d), isbn(i)
        unchecked = bool(
            (d and not normalized_doi)
            or (i and not normalized_isbn)
            or (title and not plain(title))
        )
        return dict(
            template=name,
            title=plain(title),
            date=plain(date),
            doi=normalized_doi,
            isbn=normalized_isbn,
            archive=bool(archive),
            missing_title=not unchecked and not title and name not in ("Citation", "Literatur"),
            unchecked=unchecked,
        )
    except ValueError:
        return dict(template=name, unchecked=True)


def inspect_source(text: str, tr: bool, confirmed: set[str]) -> dict:
    """Count literal ref nodes in document order, retaining the first bounded detail window."""
    try:
        code = mw.parse(text, skip_style_tags=True)
    except mw.parser.ParserError as exc:
        raise ValueError("Invalid wikitext") from exc
    sections = [dict(title="", level=1, refs=0)]
    markers = []
    refs = []
    bodies: dict[str, int] = {}
    definitions: dict[tuple[str, str], list[int]] = {}
    names: list[tuple[str, str] | None] = []
    count = 0
    for node in code.nodes:
        if isinstance(node, Heading):
            sections.append(
                dict(title=plain(str(node.title).strip()) or "", level=node.level, refs=0)
            )
            continue
        if isinstance(node, Template) and tr:
            candidates = [node]
            if template_name(node, tr) == "Çoklu sorun":
                for param in node.params:
                    candidates.extend(param.value.ifilter_templates(recursive=False))
            for candidate in candidates:
                name = template_name(candidate, tr)
                canonical = ALIASES.get(name, name)
                if canonical in confirmed:
                    markers.append(
                        dict(template=canonical, spelling=name, section=len(sections) - 1)
                    )
        if not isinstance(node, Tag | Template | mw.nodes.Wikilink):
            continue
        if re.search(r"<includeonly\b|\{\{\s*#", str(node), re.I):
            continue
        # A wrapper (e.g. references, infobox or table) can contain literal tags.
        tags = (
            [node]
            if isinstance(node, Tag) and str(node.tag).lower() == "ref"
            else (
                mw.wikicode.Wikicode([node]).ifilter_tags(
                    matches=lambda t: str(t.tag).lower() == "ref"
                )
            )
        )
        for tag in tags:
            count += 1
            sections[-1]["refs"] += 1
            attrs = [(str(a.name).lower(), str(a.value or "").strip()) for a in tag.attributes]
            attr = dict(attrs)
            key = (attr.get("group", ""), attr["name"]) if attr.get("name") else None
            if key and not tag.self_closing:
                definitions.setdefault(key, []).append(count)
            if count > MAX_REFS:
                continue
            body = str(tag.contents).strip()
            row: dict[str, Any] = dict(section=len(sections) - 1)
            names.append(key)
            refs.append(row)
            if (
                len(attr) != len(attrs)
                or "name" in attr
                and (not key or key[1].isdigit())
                or set(attr) - {"name", "group"}
                or (key and any(any(c in value for c in "{}<>[]&") for value in key))
            ):
                row["unchecked"] = True
                names[-1] = None
                continue
            if tag.self_closing:
                row["call"] = True
                continue
            if not body:
                row["unchecked"] = True
                continue
            if body in bodies:
                row["duplicate"] = bodies[body]
            bodies.setdefault(body, count)
            citations = []
            for template in tag.contents.ifilter_templates(recursive=False):
                name = template_name(template, tr)
                if name in CITATIONS:
                    citations.append((template, name))
                if tr and ALIASES.get(name, name) == "Ölü bağlantı" and "Ölü bağlantı" in confirmed:
                    row["dead"] = True
            if len(citations) == 1:
                row.update(metadata(*citations[0]))
            elif citations:
                row["unchecked"] = True

    for key, row in zip(names, refs, strict=True):
        targets = definitions.get(key, []) if key else []
        if row.get("call"):
            if (
                len(targets) == 1
                and targets[0] <= MAX_REFS
                and not refs[targets[0] - 1].get("unchecked")
            ):
                row["reuse"] = targets[0]
            else:
                row["unchecked"] = True
        elif len(targets) > 1:
            section = row["section"]
            row.clear()
            row.update(section=section, unchecked=True)
    # Extra starts can be malformed or literal examples. Never infer an editor task.
    partial = len(re.findall(r"<ref\b", text, re.I)) != count
    observed = {m["template"] for m in markers}
    return dict(
        sections=sections[:MAX_SECTIONS],
        section_count=len(sections) - 1,
        references=refs,
        ref_count=count,
        markers=markers[:40],
        partial=partial
        or count > MAX_REFS
        or len(sections) > MAX_SECTIONS
        or len(markers) > 40
        or bool(
            confirmed - observed - ({"Ölü bağlantı"} if any(r.get("dead") for r in refs) else set())
        ),
    )
