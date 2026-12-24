"""Materialize a serving index separately. Readers never see a partially indexed file."""

import hashlib
import json
import os
import sqlite3
import time
from array import array
from contextlib import closing
from pathlib import Path

from backend.snapshot import fold

ANCHORS = (
    "Astronomi",
    "Biyoloji",
    "Edebiyat",
    "Müzik",
    "Sinema",
    "Futbol",
    "Osmanlı İmparatorluğu",
    "İstanbul",
    "Avrupa",
    "Amerika Birleşik Devletleri",
    "Türkiye",
    "Türkçe",
)
SCHEMA = """
CREATE TABLE article(
 id INTEGER PRIMARY KEY, title TEXT NOT NULL UNIQUE, revision INTEGER, item TEXT,
 incoming INTEGER DEFAULT 0, outgoing INTEGER DEFAULT 0, unmatched INTEGER DEFAULT 0,
 hub INTEGER DEFAULT 0
);
CREATE TABLE alias(id INTEGER PRIMARY KEY, title TEXT UNIQUE, dest INTEGER);
CREATE TABLE lookup(name TEXT, id INTEGER, label TEXT, PRIMARY KEY(name,id,label)) WITHOUT ROWID;
CREATE TABLE edge(src INTEGER,dst INTEGER,via INTEGER,PRIMARY KEY(src,dst)) WITHOUT ROWID;
CREATE TABLE category(id INTEGER PRIMARY KEY, title TEXT);
CREATE TABLE member(pid INTEGER,cid INTEGER,PRIMARY KEY(pid,cid)) WITHOUT ROWID;
CREATE TABLE metadata(content TEXT);
"""


def partition(db):
    """First matching anchor wins. A zero hub is the explicit remainder."""
    db.execute("UPDATE article SET hub=0")
    groups = []
    for name in ANCHORS:
        result = db.execute("SELECT id FROM article WHERE title=?", (name,)).fetchone()
        if result:
            hub = result[0]
            db.execute(
                """UPDATE article SET hub=? WHERE hub=0 AND id IN (
                          SELECT src FROM edge WHERE dst=?)""",
                (hub, hub),
            )
            groups.append((hub, name))
    digest = hashlib.sha256()
    for pid, hub in db.execute("SELECT id,hub FROM article ORDER BY id"):
        digest.update(f"{pid},{hub}\n".encode())
    sizes = dict(db.execute("SELECT hub,count(*) FROM article GROUP BY hub"))
    return (
        [
            {"id": key, "title": name, "size": sizes.get(key, 0)}
            for key, name in [*groups, (0, None)]
        ],
        digest.hexdigest(),
    )


def flows(db, groups):
    """Count all ordered pairs between partitions with one sequential scan."""
    index = {group["id"]: i for i, group in enumerate(groups)}
    by_id = array("B", [255]) * (db.execute("SELECT max(id) FROM article").fetchone()[0] + 1)
    for pid, hub in db.execute("SELECT id,hub FROM article"):
        by_id[pid] = index[hub]
    matrix = [[0] * len(groups) for _ in groups]
    for src, dst in db.execute("SELECT src,dst FROM edge"):
        matrix[by_id[src]][by_id[dst]] += 1
    return matrix


def materialize(db, extra):
    db.create_function("fold", 1, fold, deterministic=True)
    db.executescript(SCHEMA)
    db.execute("""INSERT INTO article(id,title,revision)
                SELECT id,title,revision FROM stage.page WHERE redirect=0 ORDER BY id""")
    db.execute("""INSERT INTO alias SELECT id,title,dest FROM stage.page
                WHERE redirect AND dest IS NOT NULL ORDER BY id""")
    db.execute("""INSERT INTO lookup SELECT fold(title),id,title FROM article
               UNION ALL SELECT fold(title),dest,title FROM alias ORDER BY 1,2,3""")
    if extra:
        db.execute("""UPDATE article SET item=e.item FROM stage.entity e WHERE article.id=e.id""")
        db.execute("INSERT INTO category SELECT id,name FROM stage.target WHERE ns=14")
        db.execute("""INSERT OR IGNORE INTO member SELECT m.pid,m.cid
                   FROM stage.membership m JOIN article a ON a.id=m.pid
                   JOIN category c ON c.id=m.cid ORDER BY m.pid,m.cid""")
        db.execute("CREATE INDEX members ON member(cid,pid)")
    db.commit()
    print("Indexing links", flush=True)
    # External group-sort. Prefer direct evidence over a resolved redirect.
    db.execute("""INSERT INTO edge SELECT src,dst,min(via) FROM stage.raw
                GROUP BY src,dst ORDER BY src,dst""")
    db.execute("CREATE INDEX reverse_edge ON edge(dst,src)")
    db.execute("""UPDATE article SET unmatched=g.n FROM
             (SELECT src,count(*) n FROM stage.unresolved GROUP BY src) g WHERE article.id=g.src""")
    for field, key in (("incoming", "dst"), ("outgoing", "src")):
        db.execute(f"""UPDATE article SET {field}=g.n FROM
                   (SELECT {key},count(*) n FROM edge GROUP BY {key}) g WHERE article.id=g.{key}""")
    print("Building partitions", flush=True)
    groups, digest = partition(db)
    db.execute("CREATE INDEX region ON article(hub,id)")
    return groups, digest


def publish(staging: Path, output: Path, date, identity, hashes):
    start = time.monotonic()
    work = output.with_suffix(".building.sqlite")
    # Exclusive creation also rejects accidental reuse or a dangling symlink.
    work.touch(exist_ok=False)
    with closing(sqlite3.connect(work)) as db:
        db.execute("PRAGMA cache_size=-98304")
        db.execute("PRAGMA temp_store=FILE")
        db.execute("ATTACH DATABASE ? AS stage", (str(staging),))
        groups, digest = materialize(db, "page_props" in hashes)
        key, raw, acquired = db.execute("SELECT identity,counts,acquired FROM progress").fetchone()
        counts = json.loads(raw)
        n, inbound, outbound = db.execute(
            "SELECT count(*),sum(incoming),sum(outgoing) FROM article"
        ).fetchone()
        edges = db.execute("SELECT count(*) FROM edge").fetchone()[0]
        matrix = flows(db, groups)
        if (
            key != identity
            or not n
            or n != sum(g["size"] for g in groups)
            or inbound != edges
            or outbound != edges
            or sum(map(sum, matrix)) != edges
            or edges > counts.get("eligible", 0)
            or counts["rows"] * 2 != sum(counts.values())
            or db.execute("PRAGMA main.quick_check").fetchall() != [("ok",)]
        ):
            raise ValueError("Inconsistent snapshot")
        metadata = dict(
            project="trwiki",
            date=date,
            version=identity,
            method=1,
            acquired=acquired,
            sources=hashes,
            counts=counts,
            articles=n,
            links=edges,
            groups=groups,
            matrix=matrix,
            checksum=digest,
            partial=True,
        )
        db.execute("INSERT INTO metadata VALUES(?)", (json.dumps(metadata),))
        db.commit()
    # Atomically expose a complete file without clobbering unrelated databases.
    if os.name == "nt":
        work.rename(output)  # On Windows rename fails when output already exists.
    else:
        os.link(work, output)
        work.unlink()
    print(
        "Publication",
        round(time.monotonic() - start, 2),
        "s",
        n,
        "articles",
        edges,
        "links",
        digest,
    )
