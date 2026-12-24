"""Build a new, spatially indexed copy of a verified snapshot, entirely offline."""

import argparse
import hashlib
import json
import os
import random
import sqlite3
import time
from contextlib import closing
from pathlib import Path

import igraph as ig
import numpy as np

from .map_evidence import eligible_categories, profiles

SEED = 42
SCHEMA = """
CREATE TABLE place(pid INTEGER PRIMARY KEY,x INTEGER,y INTEGER,zone INTEGER,
 sector INTEGER,external INTEGER,peer INTEGER);
CREATE TABLE tile(z INTEGER,x INTEGER,y INTEGER,priority INTEGER,pid INTEGER,
 PRIMARY KEY(z,x,y,priority)) WITHOUT ROWID;
CREATE TABLE landscape(content TEXT);
"""
# World units, independent of screen, device pixel ratio and viewport.
WIDTH, HEIGHT = 1500000, 1000000


def pack(sizes, aspect):
    """Place larger groups first. Search concentric elliptical rings for free space."""
    radii = (sizes / sizes.max()) ** 0.43
    result = np.zeros((len(sizes), 3))
    angle = np.arange(144) * np.pi * 2 / 144
    directions = np.column_stack([np.cos(angle) * aspect, np.sin(angle)])
    for i, radius in enumerate(radii):
        if not i:
            result[i, 2] = radius
            continue
        # Intersect rays with the inflated disks. Take the nearest outer tangent.
        dx, dy = directions.T
        x, y, r = result[:i].T
        a = (dx**2 + dy**2)[:, None]
        b = np.outer(dx, x) + np.outer(dy, y)
        d = b**2 - a * (x**2 + y**2 - (r + radius * 1.04) ** 2)
        distance = np.where(d < 0, 0, (b + np.sqrt(np.maximum(d, 0))) / a).max(axis=1)
        j = distance.argmin()
        result[i, :2] = directions[j] * distance[j]
        result[i, 2] = radius
    return result


def positions(zone, sector, prominence):
    """Two levels of packing. Keep prominent pages near the middle of each region."""
    rng = np.random.default_rng(SEED)
    sizes = np.bincount(zone)
    # Reserve one small outer area for the singleton and tiny communities.
    major = min(160, len(sizes))
    buckets = np.minimum(zone, major)
    masses = np.bincount(buckets)
    disks = pack(masses, 1.5)
    xy = np.empty((len(zone), 2))
    order = np.lexsort((np.arange(len(zone)), -prominence, sector, buckets))
    for (x, y, radius), group in zip(disks, np.split(order, masses.cumsum()[:-1]), strict=True):
        _, starts, counts = np.unique(sector[group], return_index=True, return_counts=True)
        ranking = np.argsort(-counts, kind="stable")
        # Small intersections share packing space, never a membership identifier.
        parts = [group[starts[j] : starts[j] + counts[j]] for j in ranking]
        if len(parts) > 80:
            parts = [*parts[:79], np.concatenate(parts[79:])]
        sub = pack(np.array(list(map(len, parts))), 1)
        sub /= np.max(np.linalg.norm(sub[:, :2], axis=1) + sub[:, 2])
        for (u, v, r), pages in zip(sub, parts, strict=True):
            n = len(pages)
            # Keep the representative central but spread the other degree ranks.
            rng.shuffle(pages[1:])
            a = np.arange(n) * 2.39996323 + rng.uniform(0, 6.28, n)
            rho = (np.arange(n) / n) ** 0.54
            # A modest angular distortion breaks regular rings without moving labels at runtime.
            rho *= 0.96 + 0.14 * np.cos(3 * a + u * 9 + rho * 4)
            offsets = np.column_stack([np.cos(a) * rho, np.sin(a) * rho])
            xy[pages] = [x, y] + radius * ([u, v] + offsets * r)
    # Two smooth shears soften circular packing boundaries. Distances are schematic.
    xy[:, 0] += 0.12 * np.sin(3 * xy[:, 1])
    xy[:, 1] += 0.08 * np.sin(4 * xy[:, 0])
    xy -= xy.min(axis=0)
    return np.rint(
        (0.035 + 0.93 * xy / np.maximum(xy.max(axis=0), 0.001)) * [WIDTH, HEIGHT]
    ).astype(int)


def detect(edges, n, resolution):
    ig.set_random_number_generator(random.Random(SEED))
    graph = ig.Graph(n, edges, directed=False)
    groups = graph.community_leiden(
        objective_function="modularity", resolution=resolution, n_iterations=2
    )
    print("Leiden", resolution, len(groups), round(groups.modularity, 6), flush=True)
    return np.array(groups.membership)


def rank(values):
    order = np.argsort(-np.bincount(values), kind="stable")
    return np.argsort(order)[values]


def prominence(edges, groups):
    """Harmonic mean of internal in/out degrees. No reverse link is implied."""
    incoming = np.zeros(len(groups), dtype=np.int64)
    outgoing = np.zeros_like(incoming)
    for i in range(0, len(edges), 1000000):
        s, t = edges[i : i + 1000000].T
        local = groups[s] == groups[t]
        incoming += np.bincount(t[local], minlength=len(groups))
        outgoing += np.bincount(s[local], minlength=len(groups))
    return 2 * incoming * outgoing / np.maximum(1, incoming + outgoing)


def structure(edges, zone, incoming):
    """Keep ordered cross-group counts and one real local outgoing example per source."""
    n = len(zone)
    external = np.zeros(n, dtype=int)
    best = np.zeros(n, dtype=np.int64)
    flows = np.zeros((64, 64), dtype=np.int64)
    for i in range(0, len(edges), 1000000):
        s, t = edges[i : i + 1000000].T
        a, b = zone[s], zone[t]
        cross = a != b
        external += np.bincount(s[cross], minlength=n)
        mask = cross & (a < 64) & (b < 64)
        flows += np.bincount(64 * a[mask] + b[mask], minlength=4096).reshape(64, 64)
        local = t[~cross]
        np.maximum.at(best, s[~cross], incoming[local] * (n + 1) + n - local)
    links = sorted(
        ((int(flows[a, b]), int(a), int(b)) for a, b in zip(*flows.nonzero(), strict=True)),
        reverse=True,
    )
    return external, np.where(best, n - best % (n + 1), n), links[:96]


def index(db, ids, xy, incoming):
    # Interleave a stable spatial sample with high in-degree landmarks.
    rng = np.random.default_rng(SEED)
    score = np.where(rng.random(len(ids)) < 0.0036, 1e9 + rng.random(len(ids)), incoming)
    for z in range(7):
        x, y = (xy * (1 << z) // [WIDTH, HEIGHT]).T
        tile = x * (1 << z) + y
        order = np.lexsort((ids, -score, tile))
        _, starts, counts = np.unique(tile[order], return_index=True, return_counts=True)
        priority = np.arange(len(ids)) - np.repeat(starts, counts)
        take = priority < (3600 if not z else 1200)
        rows = np.column_stack((x[order[take]], y[order[take]], priority[take], ids[order[take]]))
        db.executemany("INSERT INTO tile VALUES(?,?,?,?,?)", ((z, *row) for row in rows.tolist()))


def build(db, evidence=None):
    started = time.monotonic()
    meta = json.loads(db.execute("SELECT content FROM metadata").fetchone()[0])
    if meta["project"] != "trwiki" or meta["method"] != 1 or not meta["links"]:
        raise ValueError("Requires a linked trwiki v1 snapshot")
    categories = eligible_categories(db, evidence, meta) if evidence else None
    ids, incoming = np.array(db.execute("SELECT id,incoming FROM article ORDER BY id").fetchall()).T
    if len(ids) != meta["articles"] or ids[-1] > 20000000:
        raise ValueError("Inconsistent article table")
    lookup = np.full(ids[-1] + 1, -1, dtype=np.int32)
    lookup[ids] = np.arange(len(ids))
    edges = lookup[
        np.fromiter(
            db.execute("SELECT src,dst FROM edge ORDER BY src,dst"), dtype=np.dtype((np.int32, 2))
        )
    ]
    if len(edges) != meta["links"] or np.any(edges < 0):
        raise ValueError("Inconsistent edges")
    print("Read", len(ids), len(edges), round(time.monotonic() - started, 2), flush=True)
    zone = rank(detect(edges, len(ids), 1))
    fine = detect(edges, len(ids), 12)
    _, intersection = np.unique(zone * (fine.max() + 1) + fine, return_inverse=True)
    sector = rank(intersection)
    print("Partitioned", round(time.monotonic() - started, 2), flush=True)
    broad = prominence(edges, zone)
    regional = prominence(edges, sector)
    xy = positions(zone, sector, regional)
    external, peer, flows = structure(edges, zone, incoming)
    del edges
    rows = np.column_stack((ids, xy, zone, sector, external, np.append(ids, 0)[peer])).astype("<i8")
    digest = hashlib.sha256(rows.tobytes()).hexdigest()
    print("Positioned", round(time.monotonic() - started, 2), digest, flush=True)
    db.executescript(SCHEMA)
    db.executemany("INSERT INTO place VALUES(?,?,?,?,?,?,?)", rows.tolist())
    index(db, ids, xy, incoming)

    def landmarks(groups, score, limit):
        sizes = np.bincount(groups)
        order = np.lexsort((ids, -incoming, -score, groups))
        samples = order[np.r_[0, sizes.cumsum()[:-1]][:limit]]
        return [[int(ids[j]), int(sizes[groups[j]])] for j in samples]

    sizes = np.bincount(zone)
    centers = np.column_stack([np.rint(np.bincount(zone, weights=axis) / sizes) for axis in xy.T])
    data = dict(
        method=2,
        version=meta["version"],
        digest=digest,
        zones=int(zone.max() + 1),
        singles=int(sum(np.bincount(zone) == 1)),
        sectors=int(sector.max() + 1),
        groups=landmarks(zone, broad, 64),
        centers=centers[:64].astype(int).tolist(),
        regions=landmarks(sector, regional, 256),
        flows=flows,
    )
    if categories is not None:
        data["evidence"] = profiles(db, lookup, zone, categories)
    db.execute("INSERT INTO landscape VALUES(?)", (json.dumps(data),))
    db.commit()
    if db.execute("PRAGMA quick_check").fetchall() != [("ok",)]:
        raise ValueError("Inconsistent layout")
    print(
        "Finished",
        data["zones"],
        data["singles"],
        data["sectors"],
        round(time.monotonic() - started, 2),
        flush=True,
    )


def publish(source: Path, output: Path, evidence: Path | None = None):
    root = Path(__file__).resolve().parents[1]
    if output.suffix != ".sqlite" or any(
        p.resolve().is_relative_to(root / base)
        for p in (source, output)
        for base in ("dist", "frontend")
    ):
        raise ValueError("Use a private .sqlite output and keep snapshots outside web roots")
    work = output.with_suffix(".building.sqlite")
    if output.exists():
        raise FileExistsError(output)
    work.touch(exist_ok=False)
    with closing(sqlite3.connect(work)) as db:
        with closing(sqlite3.connect(source.resolve().as_uri() + "?mode=ro", uri=True)) as src:
            src.backup(db)
        db.execute("PRAGMA trusted_schema=OFF")
        build(db, evidence)
    if os.name == "nt":
        work.rename(output)
    else:
        os.link(work, output)
        work.unlink()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--evidence", type=Path, help="Matching page and page_props dump directory")
    args = parser.parse_args()
    publish(args.snapshot, args.output, args.evidence)
