"""Reconcile a sample against verified trwiki SQL files, independently of the importer.

The QID check tests the local page_props join only. Wikidata sitelinks need a
separate source and matching observation dates. This offline script logs counts only.
"""

import argparse
import csv
import gzip
import hashlib
import json
import sqlite3
from collections import Counter
from contextlib import closing
from datetime import datetime
from pathlib import Path

# Public geographic, cultural, scientific, biographical and sports articles.
# Include navigation-heavy candidates. SQL alone cannot identify template authorship.
PANEL = {
    "Ankara",
    "İstanbul",
    "İzmir",
    "Iğdır",
    "Isparta",
    "Çanakkale",
    "Şanlıurfa",
    "Türkiye",
    "Türkçe",
    "Dünya",
    "Ay",
    "Güneş",
    "Su",
    "Matematik",
    "Fizik",
    "Biyoloji",
    "Müzik",
    "Mustafa Kemal Atatürk",
    "Yaşar Kemal",
    "Marie Curie",
    "Satranç",
    "Futbol",
    "Süper Lig",
    "2022 FIFA Dünya Kupası",
    "2024 Yaz Olimpiyatları",
    "Türkiye'nin illeri",
}


def tuples(prefix, table):
    with gzip.open(f"{prefix}-{table}.sql.gz", "rb") as source:
        while raw := source.readline(1048577):
            if len(raw) > 1048576:
                raise ValueError("Oversized audit row")
            if raw[:1] == b"(":
                if raw[-3:] not in (b"),\n", b");\n"):
                    raise ValueError("Expected one tuple per line")
                yield raw[1:-3]


def decode(raw):
    # Decode just text columns. CSV's escape character covers escaped apostrophes
    # and backslashes in titles. Discard binary fields without transcoding them.
    return next(csv.reader([raw.decode()], quotechar="'", escapechar="\\", strict=True))


def sample(prefix):
    names, sources, candidates = {}, {}, {}
    short = 0
    for raw in tuples(prefix, "page"):
        if raw.split(b",", 2)[1] != b"0":
            continue
        fields = decode(raw)
        pid, title = int(fields[0]), fields[2].replace("_", " ")
        if fields[3] == "1":
            names[title] = -pid
            continue
        names[title] = pid
        if pid % 4093 == 0:
            candidates[pid] = title
        if title in PANEL:
            sources[pid] = title, int(fields[8])
        elif short < 6 and 90 <= int(fields[9]) <= 500:
            sources[pid] = title, int(fields[8])
            short += 1

    qids = {}
    for raw in tuples(prefix, "page_props"):
        if b",'wikibase_item'," in raw:
            page, prop, item, _ = decode(raw)
            if prop == "wikibase_item" and int(page) in candidates:
                qids[int(page)] = (candidates[int(page)], item)
    if len(qids) < 100 or short < 6 or len(sources) - short < 20:
        raise ValueError("Insufficient sample coverage")
    items = dict(sorted(qids.items())[:100])

    redirects = {}
    for raw in tuples(prefix, "redirect"):
        page, ns, title, interwiki, _ = decode(raw)
        if ns == "0" and interwiki in ("", "NULL"):
            redirects[int(page)] = names.get(title.replace("_", " "))

    requests = {str(pid).encode(): [] for pid in sources}
    for raw in tuples(prefix, "pagelinks"):
        page, ns, target = raw.split(b",")
        if page in requests and ns == b"0":
            requests[page].append(target)
    wanted = {target for targets in requests.values() for target in targets}
    resolved = {}
    for raw in tuples(prefix, "linktarget"):
        target, ns, _ = raw.split(b",", 2)
        if target not in wanted or ns != b"0":
            continue
        name = decode(raw)[2].replace("_", " ")
        endpoint = names.get(name)
        via = -endpoint if endpoint and endpoint < 0 else 0
        for _ in range(8):
            if not endpoint or endpoint > 0:
                break
            endpoint = redirects.get(-endpoint)
        if endpoint and endpoint > 0:
            resolved[target] = (endpoint, via)
    edges = {}
    for page, targets in requests.items():
        outgoing = {}
        for target in targets:
            if target in resolved:
                endpoint, via = resolved[target]
                if endpoint != int(page):
                    outgoing[endpoint] = min(via, outgoing.get(endpoint, via))
        edges[int(page)] = outgoing
    return sources, items, edges


def audit(db, sources, items, edges):
    differences = Counter(missing=0, extra=0, wrong_redirect=0, wrong_item=0, wrong_source=0)
    for pid, source in sources.items():
        actual = db.execute("SELECT title,revision FROM article WHERE id=?", (pid,)).fetchone()
        differences["wrong_source"] += actual != source
        observed = dict(db.execute("SELECT dst,via FROM edge WHERE src=?", (pid,)))
        expected = edges[pid]
        differences["missing"] += len(expected.keys() - observed.keys())
        differences["extra"] += len(observed.keys() - expected.keys())
        differences["wrong_redirect"] += sum(
            observed[key] != expected[key] for key in observed.keys() & expected.keys()
        )
    for pid, pair in items.items():
        actual = db.execute("SELECT title,item FROM article WHERE id=?", (pid,)).fetchone()
        differences["wrong_item"] += actual != pair
    return differences


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("date")
    parser.add_argument("database", type=Path)
    args = parser.parse_args()
    datetime.strptime(args.date, "%Y%m%d")
    uri = args.database.resolve().as_uri() + "?mode=ro"
    prefix = args.directory / f"trwiki-{args.date}"
    with closing(sqlite3.connect(uri, uri=True)) as db:
        metadata = json.loads(db.execute("SELECT content FROM metadata").fetchone()[0])
    if metadata["project"] != "trwiki" or metadata["date"] != args.date:
        raise ValueError("Wrong snapshot")
    for table in ("page", "redirect", "pagelinks", "linktarget", "page_props"):
        with Path(f"{prefix}-{table}.sql.gz").open("rb") as file:
            if hashlib.file_digest(file, "sha1").hexdigest() != metadata["sources"].get(table):
                raise ValueError("Input differs from recorded snapshot")
    sources, items, edges = sample(prefix)
    links = sum(map(len, edges.values()))
    redirects = sum(via > 0 for row in edges.values() for via in row.values())
    if redirects < 100 or links - redirects < 100:
        raise ValueError("Insufficient direct or redirected links")
    print(
        json.dumps(
            dict(
                sources=len(sources),
                direct=links - redirects,
                redirects=redirects,
                items=len(items),
            )
        )
    )
    with closing(sqlite3.connect(uri, uri=True)) as db:
        if json.loads(db.execute("SELECT content FROM metadata").fetchone()[0]) != metadata:
            raise ValueError("Snapshot changed during audit")
        differences = audit(db, sources, items, edges)
    print(json.dumps(differences))
    return int(any(differences.values()))


if __name__ == "__main__":
    raise SystemExit(main())
