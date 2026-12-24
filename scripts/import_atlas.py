"""Build a versioned trwiki snapshot locally. No network or database credentials."""

import argparse
import hashlib
import json
import re
import sqlite3
import time
from array import array
from collections import Counter
from contextlib import closing
from datetime import UTC, datetime
from pathlib import Path

from .dump_rows import identifier, rows, title, verify

CHECKPOINT = 1_000_000


def articles(db, source):
    db.execute("""CREATE TABLE page(id INTEGER PRIMARY KEY, title TEXT UNIQUE NOT NULL,
                redirect INTEGER, revision INTEGER, dest INTEGER)""")

    def mainspace():
        for _, row in rows(source, "page"):
            if row[1] != b"0":
                continue
            pid = identifier(row[0])
            if row[3] not in (b"0", b"1") or not 0 < int(row[8]) < 2**53:
                raise ValueError("Invalid page flags or revision")
            yield pid, title(row[2]), int(row[3]), int(row[8]), pid if row[3] == b"0" else None

    db.executemany("INSERT INTO page VALUES(?,?,?,?,?)", mainspace())


def redirects(db, source):
    db.execute("CREATE TABLE redirect(id INTEGER PRIMARY KEY, name TEXT)")
    db.executemany(
        "INSERT INTO redirect VALUES(?,?)",
        (
            (identifier(r[0]), title(r[2]))
            for _, r in rows(source, "redirect")
            if r[1] == b"0" and r[3] in (b"''", b"NULL")
        ),
    )
    # Resolve at most eight hops. Materialize each round so row order is immaterial.
    for _ in range(8):
        db.execute("""WITH resolved AS MATERIALIZED (
            SELECT r.id, p.dest FROM redirect r JOIN page p ON p.title=r.name
            WHERE p.dest IS NOT NULL)
            UPDATE page SET dest=resolved.dest FROM resolved
            WHERE page.id=resolved.id AND page.redirect AND page.dest IS NULL""")
        if not db.execute("SELECT changes()").fetchone()[0]:
            break


def targets(db, source):
    db.execute("CREATE TABLE target(id INTEGER PRIMARY KEY, ns INTEGER, name TEXT)")
    db.executemany(
        "INSERT INTO target VALUES(?,?,?)",
        (
            (identifier(r[0]), int(r[1]), title(r[2]) if r[1] in (b"0", b"14") else None)
            for _, r in rows(source, "linktarget")
        ),
    )


def properties(db, source):
    db.execute("CREATE TABLE entity(id INTEGER PRIMARY KEY, item TEXT)")

    def items():
        for _, r in rows(source, "page_props"):
            if r[1] == b"'wikibase_item'":
                if not re.fullmatch(rb"'Q[1-9][0-9]{0,18}'", r[2]):
                    raise ValueError("Unexpected item ID")
                yield identifier(r[0]), r[2][1:-1].decode("ascii")

    db.executemany("INSERT INTO entity VALUES(?,?)", items())


def categories(db, source):
    db.execute("CREATE TABLE membership(pid INTEGER,cid INTEGER)")
    db.executemany(
        "INSERT INTO membership VALUES(?,?)",
        (
            (identifier(r[0]), identifier(r[6]))
            for _, r in rows(source, "categorylinks")
            if r[4] == b"'page'"
        ),
    )


def lookups(db):
    pages = array("i", [0]) * (db.execute("SELECT max(id) FROM page").fetchone()[0] + 1)
    for pid, dest, redirect in db.execute("SELECT id,dest,redirect FROM page"):
        pages[pid] = -(dest or 0) if redirect else pid
    mapping = array("i", [-2]) * (db.execute("SELECT max(id) FROM target").fetchone()[0] + 1)
    for tid, ns, pid in db.execute("""SELECT t.id,t.ns,p.id FROM target t
                            LEFT JOIN page p ON t.ns=0 AND p.title=t.name"""):
        mapping[tid] = -1 if ns else (pid or 0)
    return pages, mapping


def links(db, source):
    pages, targets_by_id = lookups(db)
    db.execute("CREATE TABLE IF NOT EXISTS raw(src INTEGER,dst INTEGER,via INTEGER)")
    db.execute("CREATE TABLE IF NOT EXISTS unresolved(src INTEGER)")
    start, counts = db.execute("SELECT pos,counts FROM progress").fetchone()
    stats = Counter(json.loads(counts))
    batch = []
    misses = []

    def flush(position):
        db.executemany("INSERT INTO raw VALUES(?,?,?)", batch)
        db.executemany("INSERT INTO unresolved VALUES(?)", misses)
        batch.clear()
        misses.clear()
        db.execute("UPDATE progress SET pos=?, counts=?", (position, json.dumps(stats)))

    position = start
    for pos, (a, namespace, b) in rows(source, "pagelinks", start):
        if len(batch) + len(misses) >= 50000:
            flush(position)
        if stats["rows"] and stats["rows"] % CHECKPOINT == 0:
            flush(position)
            db.commit()
        position = pos
        stats["rows"] += 1
        if namespace != b"0":
            stats["other_source"] += 1
            continue
        src, tid = identifier(a), identifier(b)
        if src >= len(pages) or pages[src] <= 0:
            stats["excluded_source"] += 1
            continue
        if tid >= len(targets_by_id) or targets_by_id[tid] == -2:
            stats["unknown_id"] += 1
            continue
        target = targets_by_id[tid]
        if target == -1:
            stats["other_target"] += 1
            continue
        if not target:
            stats["unmatched"] += 1
            misses.append((src,))
            continue
        dest = pages[target]
        if not dest:
            stats["unresolved_redirect"] += 1
        elif abs(dest) == src:
            stats["self"] += 1
        else:
            batch.append((src, abs(dest), target if dest < 0 else 0))
            stats["eligible"] += 1
    flush(position)


def stage(db, files, identity):
    db.execute("PRAGMA cache_size=-98304")
    db.execute("PRAGMA temp_store=FILE")
    db.execute("""CREATE TABLE IF NOT EXISTS progress(
                identity TEXT, step INTEGER, pos INTEGER, counts TEXT, acquired TEXT)""")
    record = db.execute("SELECT identity,step FROM progress").fetchone()
    if record and record[0] != identity:
        raise ValueError("Different inputs require a fresh staging file")
    if not record:
        with db:
            db.execute(
                "INSERT INTO progress VALUES(?,0,0,'{}',?)",
                (identity, datetime.now(UTC).isoformat()),
            )
    steps = [
        ("page", articles),
        ("redirect", redirects),
        ("linktarget", targets),
        ("pagelinks", links),
    ]
    if "page_props" in files:
        steps.extend([("page_props", properties), ("categorylinks", categories)])
    for index, (name, load) in enumerate(steps):
        if record and index < record[1]:
            continue
        before = time.monotonic()
        with db:
            db.execute("BEGIN")
            load(db, files[name])
            db.execute("UPDATE progress SET step=?", (index + 1,))
        print(name, round(time.monotonic() - before, 2), "s", flush=True)


def build(directory: Path, date: str, output: Path, extra=False):
    datetime.strptime(date, "%Y%m%d")
    if not re.fullmatch(r"[0-9]{8}", date) or output.suffix != ".sqlite":
        raise ValueError("Use YYYYMMDD and a .sqlite output")
    root = Path(__file__).resolve().parents[1]
    staging = output.with_suffix(".stage.sqlite")
    if output.exists() or staging.is_symlink():
        raise FileExistsError("Use a new private .sqlite output path")
    for path in (directory, output):
        if any(path.resolve().is_relative_to(root / base) for base in ("dist", "frontend")):
            raise ValueError("Keep inputs and snapshots outside web roots")
    files, hashes = verify(directory, date, extra)
    identity = hashlib.sha256(json.dumps([date, hashes, 2]).encode()).hexdigest()
    with closing(sqlite3.connect(staging)) as db:
        db.execute("PRAGMA locking_mode=EXCLUSIVE")
        stage(db, files, identity)
    if verify(directory, date, extra)[1] != hashes:
        raise ValueError("Changed inputs. Discard staging file before rebuilding.")
    from .publish_atlas import publish

    publish(staging, output, date, identity, hashes)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("date")
    parser.add_argument("output", type=Path)
    parser.add_argument("--extra", action="store_true", help="Include page_props and categorylinks")
    args = parser.parse_args()
    build(args.directory, args.date, args.output, args.extra)
