"""Indexed, read-only trwiki queries. Separate from all Wikimedia request budgets."""

import json
import sqlite3
import threading
import time
from contextlib import closing
from pathlib import Path

from . import atlas
from .mediawiki import Problem

CAPACITY = threading.BoundedSemaphore(2)
WINDOW = 256
PATH_EDGES = 12000
PATH_NODES = 512
PATH_DEPTH = 5


def fold(value: str):
    return value.replace("İ", "i").replace("I", "ı").casefold()


def article(db, pid):
    row = db.execute(
        """SELECT id,title,revision,item,incoming,outgoing,unmatched,hub
                     FROM article WHERE id=?""",
        (pid,),
    ).fetchone()
    if not row:
        raise Problem(404, "missing")
    return dict(row)


def alias(db, pid):
    if pid:
        return db.execute("SELECT title FROM alias WHERE id=?", (pid,)).fetchone()[0]
    return None


def neighborhood(db, req, center):
    """Scan both directions to the same key boundary before classifying reciprocity."""
    size = WINDOW if req.direction != "all" else req.limit
    found = {}
    boundary = atlas.NETWORK_MAX_ID
    for field, peer in (("src", "dst"), ("dst", "src")):
        rows = db.execute(
            f"""SELECT {peer},via FROM edge WHERE {field}=? AND {peer}>?
                           ORDER BY {peer} LIMIT ?""",
            (req.id, req.after, size + 1),
        ).fetchall()
        if len(rows) > size:
            boundary = min(boundary, rows[size - 1][0])
        for pid, via in rows[:size]:
            found.setdefault(pid, {})[field] = via
    items = []
    for pid in sorted(found):
        if pid > boundary:
            break
        pair = found[pid]
        kind = "mutual" if len(pair) == 2 else "outgoing" if "src" in pair else "incoming"
        if req.direction not in ("all", kind):
            continue
        if len(items) == req.limit:
            boundary = items[-1]["id"]
            break
        items.append(
            {
                **article(db, pid),
                "kind": kind,
                "outVia": alias(db, pair.get("src")),
                "inVia": alias(db, pair.get("dst")),
            }
        )
    cats = db.execute(
        """SELECT c.id,c.title FROM member m JOIN category c ON c.id=m.cid
                    WHERE m.pid=? ORDER BY m.cid LIMIT 13""",
        (req.id,),
    ).fetchall()
    return dict(
        center=center,
        items=items,
        categories=[dict(r) for r in cats[:12]],
        more_categories=len(cats) > 12,
        next=boundary if boundary < atlas.NETWORK_MAX_ID else None,
    )


def trace(db, forward, backward, meet):
    """Both parent maps record via on the observed source-to-target edge."""
    before = []
    current = meet
    while current is not None:
        parent, via = forward[current]
        before.append({**article(db, current), "inVia": alias(db, via)})
        current = parent
    items = before[::-1]
    while backward[meet][0] is not None:
        meet, via = backward[meet]
        items.append({**article(db, meet), "inVia": alias(db, via)})
    return dict(status="found", items=items)


def path(db, source, target):
    """Bidirectional BFS. Expand complete layers, never skip an expensive vertex."""
    parents = [{source: (None, 0)}, {target: (None, 0)}]
    if source == target:
        return trace(db, *parents, source)
    frontiers = [[source], [target]]
    remaining = PATH_EDGES
    expanded = 0
    for _ in range(PATH_DEPTH):
        side = int(len(frontiers[1]) < len(frontiers[0]))
        field, peer = ("dst", "src") if side else ("src", "dst")
        layer = []
        for pid in frontiers[side]:
            if expanded >= PATH_NODES:
                return dict(status="limited", items=[])
            expanded += 1
            for other, via in db.execute(
                f"SELECT {peer},via FROM edge WHERE {field}=? ORDER BY {peer} LIMIT ?",
                (pid, remaining + 1),
            ):
                if remaining == 0:
                    return dict(status="limited", items=[])
                remaining -= 1
                if other in parents[side]:
                    continue
                parents[side][other] = (pid, via)
                if other in parents[1 - side]:
                    return trace(db, *parents, other)
                layer.append(other)
        if not layer:
            return dict(status="disconnected", items=[])
        frontiers[side] = layer
    return dict(status="limited", items=[])


def select(db, req):
    meta = json.loads(db.execute("SELECT content FROM metadata").fetchone()[0])
    if meta["project"] != "trwiki" or meta["method"] != 1:
        raise Problem(503, "unavailable")
    if req.version and req.version != meta["version"]:
        raise Problem(409, "replaced")
    if req.view == "overview":
        return {"meta": meta}
    if req.view == "search":
        term = fold(atlas.normalize(req.q))
        hits = db.execute(
            """SELECT id,label FROM lookup WHERE name>=? AND name<?
                        ORDER BY name,id,label LIMIT ? OFFSET ?""",
            (term, term + chr(0x10FFFF), req.limit + 1, req.after),
        ).fetchall()
        more = req.after + req.limit
        result = dict(
            items=[{**article(db, pid), "matched": label} for pid, label in hits[: req.limit]],
            next=more if len(hits) > req.limit and more <= 240 else None,
            clipped=len(hits) > req.limit and more > 240,
        )
    elif req.view in ("group", "sparse", "category"):
        cursor = None
        if req.view in ("group", "sparse"):
            if not any(g["id"] == req.id for g in meta["groups"]):
                raise Problem(404, "missing")
            scan = 1024 if req.view == "sparse" else req.limit
            window = db.execute(
                "SELECT id,incoming FROM article WHERE hub=? AND id>? ORDER BY id LIMIT ?",
                (req.id, req.after, scan + 1),
            ).fetchall()
            if len(window) > scan:
                cursor = window[scan - 1][0]
            hits = [r for r in window[:scan] if req.view == "group" or r[1] <= 1]
            label = None
        else:
            category = db.execute("SELECT title FROM category WHERE id=?", (req.id,)).fetchone()
            if not category:
                raise Problem(404, "missing")
            label = category[0]
            hits = db.execute(
                "SELECT pid FROM member WHERE cid=? AND pid>? ORDER BY pid LIMIT ?",
                (req.id, req.after, req.limit + 1),
            ).fetchall()
        result = dict(
            items=[article(db, r[0]) for r in hits[: req.limit]],
            label=label,
            next=hits[req.limit - 1][0] if len(hits) > req.limit else cursor,
        )
    else:
        center = article(db, req.id)
        if req.view == "path":
            target = article(db, req.target)
            result = dict(center=center, target=target, **path(db, req.id, req.target))
        else:
            result = neighborhood(db, req, center)
    return {"meta": meta, **result}


def landscape(db, version):
    if not db.execute(
        "SELECT 1 FROM sqlite_schema WHERE type='table' AND name='landscape'"
    ).fetchone():
        return None
    data = json.loads(db.execute("SELECT content FROM landscape").fetchone()[0])
    if data["method"] not in (1, 2) or data["version"] != version:
        raise Problem(409, "replaced")
    return data


def landmarks(db, pairs, limit, evidence=None):
    if len(pairs) > limit:
        raise ValueError
    result = [
        dict(
            db.execute(
                """SELECT p.*,a.id,a.title FROM place p JOIN article a ON a.id=p.pid
                       WHERE p.pid=?""",
                (pid,),
            ).fetchone(),
            size=size,
        )
        for pid, size in pairs
    ]
    if evidence is not None:
        for index, (group, rows) in enumerate(zip(result, evidence, strict=True)):
            if group["zone"] != index or len(rows) > 3:
                raise ValueError
            group["evidence"] = [
                dict(
                    id=cid,
                    title=db.execute("SELECT title FROM category WHERE id=?", (cid,)).fetchone()[0],
                    members=members,
                    total=total,
                    item=item,
                )
                for cid, members, total, item in rows
            ]
    return result


def viewport(db, req):
    version = json.loads(db.execute("SELECT content FROM metadata").fetchone()[0])["version"]
    layout = landscape(db, version)
    if not layout or req.version != version or layout["digest"] != req.digest:
        raise Problem(409, "replaced")
    points = []
    for x in range(req.x, min(req.x + 2, 1 << req.z)):
        for y in range(req.y, min(req.y + 2, 1 << req.z)):
            rows = db.execute(
                """SELECT t.pid,p.x,p.y,p.zone,p.sector,a.incoming,a.outgoing,
                        p.external,p.peer,a.title FROM tile t
                        CROSS JOIN place p ON p.pid=t.pid CROSS JOIN article a ON a.id=t.pid
                        WHERE t.z=? AND t.x=? AND t.y=? ORDER BY t.priority LIMIT ?""",
                (req.z, x, y, 1200 if req.z else 3600),
            )
            points.extend(map(tuple, rows))
    return atlas.TileResult(
        version=version,
        digest=req.digest,
        points=points,
        regions=landmarks(db, layout["regions"], 256),
    )


def read(location: str | None, req: atlas.MapQuery | atlas.TileQuery):
    if not location:
        raise Problem(503, "offline")
    if not CAPACITY.acquire(blocking=False):
        raise Problem(429, "busy", 2)
    try:
        deadline = time.monotonic() + 0.75
        uri = Path(location).resolve().as_uri() + "?mode=ro"
        with closing(sqlite3.connect(uri, uri=True, timeout=0.1)) as db:
            db.row_factory = sqlite3.Row
            db.setlimit(sqlite3.SQLITE_LIMIT_LENGTH, 65536)
            db.set_progress_handler(lambda: int(time.monotonic() > deadline), 1000)
            db.execute("PRAGMA trusted_schema=OFF")
            db.execute("BEGIN")
            if isinstance(req, atlas.TileQuery):
                return viewport(db, req)
            result = select(db, req)
            if req.view in ("overview", "article", "path"):
                layout = landscape(db, result["meta"]["version"])
                if layout:
                    pages = [*result.get("items", [])]
                    if "center" in result:
                        pages.append(result["center"])
                    layout["places"] = {
                        p["id"]: dict(
                            db.execute("SELECT * FROM place WHERE pid=?", (p["id"],)).fetchone()
                        )
                        for p in pages
                    }
                    layout["groups"] = landmarks(
                        db, layout["groups"], 64, layout.pop("evidence", None)
                    )
                    result["layout"] = layout
            return atlas.NetworkResult.model_validate(result)
    except (sqlite3.Error, OSError, ValueError, TypeError, KeyError, IndexError) as exc:
        raise Problem(503, "unavailable") from exc
    finally:
        CAPACITY.release()
