"""Direct category observations for map examples, independent of partitioning."""

import hashlib
import re

import numpy as np

from .dump_rows import identifier, rows, title


def eligible_categories(db, directory, meta):
    """Match category pages by exact title. A category target ID is not a page ID."""
    if not {"categorylinks", "page_props"} <= meta["sources"].keys():
        raise ValueError("Category evidence requires a snapshot imported with --extra")
    date = meta["date"]
    if not re.fullmatch(r"[0-9]{8}", date):
        raise ValueError("Invalid snapshot date")

    def verified(table):
        path = directory / f"trwiki-{date}-{table}.sql.gz"
        with path.open("rb") as source:
            if hashlib.file_digest(source, "sha1").hexdigest() != meta["sources"][table]:
                raise ValueError("Category sources do not match snapshot")
        return path

    pages = {}
    for _, row in rows(verified("page"), "page"):
        if row[1] == b"14" and row[3] == b"0":
            name = title(row[2])
            # Non-hidden tracking and stub categories still exist.
            if not re.search(r"taslak|vikipedi|vikiveri|şablon", name, re.I) and name not in (
                "Yaşayan insanlar",
                "Anlam ayrımı sayfaları",
            ):
                pages[identifier(row[0])] = name
    items = {}
    for _, row in rows(verified("page_props"), "page_props"):
        pid = identifier(row[0])
        if pid not in pages:
            continue
        if row[1] == b"'hiddencat'":
            del pages[pid]
        elif row[1] == b"'wikibase_item'":
            if not re.fullmatch(rb"'Q[1-9][0-9]{0,18}'", row[2]):
                raise ValueError("Unexpected category item ID")
            items[pid] = row[2][1:-1].decode("ascii")
    verified("page")
    verified("page_props")
    by_title = {name: items.get(pid) for pid, name in pages.items()}
    return {
        cid: by_title[name]
        for cid, name in db.execute("SELECT id,title FROM category")
        if name in by_title
    }


def profiles(db, lookup, zone, categories):
    """Select up to three overrepresented categories per displayed community."""
    sizes = np.bincount(zone)
    result = [[] for _ in sizes[:64]]
    pid, cid = np.fromiter(
        db.execute("SELECT pid,cid FROM member"), dtype=np.dtype((np.int32, 2))
    ).T
    if not len(cid) or not categories:
        return result
    if pid.min() < 1 or pid.max() >= len(lookup) or np.any(lookup[pid] < 0):
        raise ValueError("Unknown category member")
    take = np.isin(cid, list(categories))
    groups = zone[lookup[pid[take]]]
    keys, totals = np.unique(cid[take], return_counts=True)
    # Count distinct members using the (pid,cid) primary key. Include the long tail
    # in the snapshot denominator, even for communities without displayed examples.
    pairs, local = np.unique(cid[take].astype(np.int64) * len(sizes) + groups, return_counts=True)
    category, group = np.divmod(pairs, len(sizes))
    total = totals[np.searchsorted(keys, category)]
    observed = local * len(zone)
    expected = total * sizes[group]
    use = np.flatnonzero(
        (group < len(result))
        & (local >= 5)
        & (local * 100 >= sizes[group])
        & (observed >= 2 * expected)
    )
    for k in use[np.lexsort((category[use], (expected - observed)[use]))]:
        row = result[group[k]]
        if len(row) < 3:
            key = int(category[k])
            row.append([key, int(local[k]), int(total[k]), categories[key]])
    return result
