"""Synthetic exports only. The optional bulk and Wikidata audits run separately."""

import gzip
import hashlib
import io
import json
import sqlite3
from contextlib import closing

import httpx
import pytest

from backend import snapshot
from backend.atlas import MapQuery
from backend.main import app
from backend.mediawiki import MediaWiki
from scripts import import_atlas
from scripts.dump_rows import FIELDS, MAX_ROW, identifier, rows
from scripts.replay_atlas import Observation, Replay, replay

DATE = "20261201"


def exports(root):
    pages = ["İstanbul", "Iğdır", "Ankara", "Eski", "Ara", "A", "B", "Yok", "Ada\\'nın", "Yalnız"]
    data = {
        "page": [
            f"{i},0,'{name}',{int(4 <= i <= 8)},0,0.12,'x',NULL,{100 + i},20,'wikitext',NULL"
            for i, name in enumerate(pages, 1)
        ]
        + [
            "11,1,'Talk',0,0,0,'x',NULL,22,10,NULL,NULL",
            "12,14,'Şehir',0,0,0,'x',NULL,23,10,NULL,NULL",
            "13,14,'Gizli',0,0,0,'x',NULL,24,10,NULL,NULL",
            "14,14,'Şehir_taslakları',0,0,0,'x',NULL,25,10,NULL,NULL",
        ],
        "redirect": [
            "4,0,'Ara','',''",
            "5,0,'Ankara','','Bölüm'",
            "6,0,'B','',''",
            "7,0,'A','',''",
            "8,0,'Ankara','en',''",
        ],
        "linktarget": [
            "1,0,'İstanbul'",
            "2,0,'Iğdır'",
            "3,0,'Ankara'",
            "4,0,'Eski'",
            "6,0,'A'",
            "7,0,'Eksik'",
            "8,0,'Yok'",
            "9,1,'Talk'",
            "10,14,'Şehir'",
            "12,14,'Gizli'",
            "13,14,'Şehir_taslakları'",
        ],
        "pagelinks": [
            "1,0,2",
            "1,0,4",
            "1,0,2",
            "2,0,1",
            "2,0,3",
            "2,0,4",
            "9,0,1",
            "1,0,1",
            "1,0,5",
            "1,0,6",
            "1,0,7",
            "1,0,8",
            "1,0,9",
            "1,0,11",
            "11,1,1",
            "4,0,2",
            "55,0,1",
        ],
        "page_props": [
            "1,'wikibase_item','Q406',NULL",
            "1,'ignored','123',NULL",
            "12,'wikibase_item','Q123',NULL",
            "13,'hiddencat','',NULL",
        ],
        "categorylinks": ["1,'binary','now','','page',1,10"],
    }
    manifest = []
    for name, records in data.items():
        path = root / f"trwiki-{DATE}-{name}.sql.gz"
        ddl = "".join(f"  `{field}` x,\n" for field in FIELDS[name].split())
        prefix = f"INSERT INTO `{name}` VALUES\n"
        payload = f"CREATE TABLE `{name}` (\n{ddl});\n" + prefix
        payload += f"({records[0]});\n"
        if len(records) > 1:
            payload += prefix + "(" + "),\n(".join(records[1:]) + ");\n"
        path.write_bytes(gzip.compress(payload.encode(), mtime=0))
        manifest.append(hashlib.sha1(path.read_bytes()).hexdigest() + "  " + path.name)
    (root / "sha1sums.txt").write_text("\n".join(manifest))


@pytest.fixture
def database(tmp_path):
    exports(tmp_path)
    output = tmp_path / "test.sqlite"
    import_atlas.build(tmp_path, DATE, output, True)
    return output


def read(db, **query):
    return snapshot.read(str(db), MapQuery(**query)).model_dump(exclude_unset=True)


def test_integrity_partition_and_evidence(database):
    meta = read(database)["meta"]
    assert meta["articles"] == 5 and meta["links"] == 5 and meta["partial"]
    assert meta["counts"] == dict(
        rows=17,
        eligible=7,
        unknown_id=2,
        unmatched=1,
        other_source=1,
        other_target=1,
        excluded_source=2,
        self=1,
        unresolved_redirect=2,
    )
    assert sum(map(sum, meta["matrix"])) == 5
    assert [g["size"] for g in meta["groups"]] == [2, 3]
    assert [p["id"] for p in read(database, view="group", id=1)["items"]] == [2, 9]
    assert [p["id"] for p in read(database, view="sparse", id=0)["items"]] == [10]
    assert read(database, view="category", id=10)["label"] == "Şehir"
    result = read(database, view="article", id=1)
    assert result["center"]["item"] == "Q406"
    assert result["center"]["unmatched"] == 1
    assert result["categories"] == [dict(id=10, title="Şehir")]
    assert [(p["id"], p["kind"], p["outVia"]) for p in result["items"]] == [
        (2, "mutual", None),
        (3, "outgoing", "Eski"),
        (9, "incoming", None),
    ]
    assert read(database, view="article", id=2)["items"][1]["outVia"] is None
    assert not read(database, view="article", id=10)["items"]
    second = database.with_name("second.sqlite")
    import_atlas.build(database.parent, DATE, second, True)
    for field in ("version", "groups", "checksum", "matrix", "counts"):
        assert read(second)["meta"][field] == meta[field]


@pytest.mark.parametrize(
    ("term", "name"), [("is", "İstanbul"), ("ığ", "Iğdır"), ("eski", "Ankara"), ("Ada", "Ada'nın")]
)
def test_search(database, term, name):
    assert read(database, view="search", q=term)["items"][0]["title"] == name


@pytest.mark.parametrize(
    ("direction", "ids"),
    [("all", [2, 3, 9]), ("mutual", [2]), ("outgoing", [3]), ("incoming", [9])],
)
def test_cursor(database, direction, ids, monkeypatch):
    monkeypatch.setattr(snapshot, "WINDOW", 1)
    after = 0
    observed = []
    while True:
        page = read(
            database,
            view="article",
            id=1,
            direction=direction,
            limit=1,
            after=after,
            version=read(database)["meta"]["version"],
        )
        observed.extend(item["id"] for item in page["items"])
        if not page["next"]:
            break
        assert page["next"] > after
        after = page["next"]
    assert observed == ids


def test_directed_paths_and_limits(database, monkeypatch):
    def path(src, dst):
        return read(database, view="path", id=src, target=dst)

    assert [p["id"] for p in path(9, 3)["items"]] == [9, 1, 3]
    assert path(9, 3)["items"][-1]["inVia"] == "Eski"
    assert path(3, 9)["status"] == "disconnected"
    assert path(1, 1)["status"] == "found"
    for key in ["PATH_EDGES", "PATH_NODES", "PATH_DEPTH"]:
        with monkeypatch.context() as m:
            m.setattr(snapshot, key, 1)
            assert path(9, 3)["status"] == "limited"


def test_recovery_and_mismatched_inputs(tmp_path, monkeypatch):
    exports(tmp_path)
    output = tmp_path / "resume.sqlite"

    def interrupt(file, name, start=0):
        for i, row in enumerate(rows(file, name, start)):
            if name == "pagelinks" and i == 5:
                raise InterruptedError
            yield row

    with monkeypatch.context() as m:
        m.setattr(import_atlas, "rows", interrupt)
        m.setattr(import_atlas, "CHECKPOINT", 1)
        with pytest.raises(InterruptedError):
            import_atlas.build(tmp_path, DATE, output)
    assert not output.exists()
    with pytest.raises(ValueError, match="Different inputs"):
        import_atlas.build(tmp_path, DATE, output, True)
    import_atlas.build(tmp_path, DATE, output)
    assert read(output)["meta"]["counts"]["rows"] == 17
    with pytest.raises(FileExistsError):
        import_atlas.build(tmp_path, DATE, output)
    next(tmp_path.glob("*-page.sql.gz")).write_bytes(b"bad")
    with pytest.raises(ValueError, match="Unverified"):
        import_atlas.build(tmp_path, DATE, tmp_path / "other.sqlite")
    with pytest.raises(ValueError, match="web roots"):
        import_atlas.build(tmp_path, DATE, import_atlas.Path("dist/unsafe.sqlite"))


def test_malformed_and_size_limits(tmp_path):
    f = tmp_path / "bad.sql.gz"
    for malformed in (
        b"INSERT INTO `page` VALUES\n(1,2);\n",
        b"(1,2),\n",
        b"x" * (MAX_ROW + 1),
        b"",
        b"INSERT INTO `unknown` VALUES\n",
    ):
        f.write_bytes(gzip.compress(malformed))
        with pytest.raises(ValueError):
            list(rows(f, "page"))
    for number in [b"-2", b"20000001", b"0"]:
        with pytest.raises(ValueError):
            identifier(number)


@pytest.mark.anyio
async def test_api_isolated_budget_and_replacement(database, monkeypatch):
    async with (
        app.router.lifespan_context(app),
        httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://local"
        ) as client,
    ):
        monkeypatch.delenv("VIKIATLAS_SNAPSHOT", raising=False)
        assert (await client.get("/api/network")).json() == {"error": "offline"}
        monkeypatch.setenv("VIKIATLAS_SNAPSHOT", str(database))
        wiki = app.state.wiki
        for _ in range(45):
            wiki.inbound.take("radar")
        response = await client.get("/api/network?view=article&id=1")
        assert response.status_code == 200 and response.headers["cache-control"] == "no-store"
        assert not wiki.outbound.calls and len(wiki.inbound.calls) == 45
        assert (await client.get("/api/network?version=" + "b" * 64)).status_code == 409
        for query in (
            "limit=49",
            "limit=0",
            "after=10",
            "id=-1",
            "view=path&id=3",
            "view=unknown",
            "view=search&q=%23",
            "view=group&id=99999999",
        ):
            assert (await client.get("/api/network?" + query)).status_code == 422
        assert (await client.get("/api/network?view=article&id=999")).status_code == 404
        with snapshot.CAPACITY, snapshot.CAPACITY:
            assert (await client.get("/api/network")).status_code == 429
        with closing(sqlite3.connect(database)) as db:
            db.execute("UPDATE metadata SET content='{}'")
            db.commit()
        assert (await client.get("/api/network")).json() == {"error": "unavailable"}


def test_reverse_frontier_and_direction(database):
    with closing(sqlite3.connect(database)) as db:
        db.row_factory = sqlite3.Row
        db.execute("INSERT INTO edge VALUES(3,10,0)")
        result = snapshot.path(db, 1, 10)
        assert [p["id"] for p in result["items"]] == [1, 3, 10]
        assert result["items"][1]["inVia"] == "Eski"
        assert snapshot.path(db, 10, 1)["status"] == "disconnected"


def test_reconciliation():
    def batch(seq, records, removed=()):
        return Observation(
            project="trwiki",
            sequence=seq,
            baseline="a" * 64,
            records=records,
            removed=list(removed),
        )

    a = dict(id=1, title="A", revision=1, links=["B"])
    b = dict(id=2, title="B", revision=2, links=[])
    first = batch(1, [a])
    state = Replay()
    assert state.apply(first) and state.edges == set()
    with pytest.raises(ValueError):
        state.apply(batch(3, [b]))
    assert state.apply(batch(2, [b])) and state.edges == {(1, 2)}
    assert not state.apply(first)
    with pytest.raises(ValueError):
        state.apply(batch(1, [b]))
    state.apply(batch(3, [dict(b, title="C"), dict(id=3, title="B", revision=4, redirect="C")]))
    assert state.edges == {(1, 2)}
    state.apply(batch(4, [dict(a, revision=5, links=[])]))
    assert not state.edges
    state.apply(batch(5, [], [2, 3]))
    assert list(state.pages) == [1]
    with pytest.raises(ValueError):
        state.apply(batch(6, [dict(b, title="A")]))
    with pytest.raises(ValueError):
        replay(io.BytesIO(b"x" * 1048577))
    with pytest.raises(ValueError):
        batch(6, [dict(id=1, title="A", revision=9)])
    assert len(replay(io.BytesIO(first.model_dump_json().encode())).pages) == 1


@pytest.mark.anyio
async def test_item_transport():
    async def upstream(request):
        assert request.url.host == "www.wikidata.org" and request.method == "GET"
        return httpx.Response(200, json={"entities": {}})

    async with httpx.AsyncClient(transport=httpx.MockTransport(upstream)) as client:
        assert await MediaWiki(client).read(action="wbgetentities") == {"entities": {}}


@pytest.mark.anyio
async def test_tiles_are_bounded_versioned_and_local(database, monkeypatch):
    version = read(database)["meta"]["version"]
    params = dict(version=version, digest="d" * 64, z=0, x=0, y=0)
    monkeypatch.setenv("VIKIATLAS_SNAPSHOT", str(database))
    async with (
        app.router.lifespan_context(app),
        httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://local"
        ) as client,
    ):

        async def tile(**overrides):
            return await client.get("/api/network/tiles", params=params | overrides)

        assert (await tile()).status_code == 409
        with closing(sqlite3.connect(database)) as db:
            db.executescript("""
            CREATE TABLE landscape(content TEXT);
            CREATE TABLE place(pid INTEGER PRIMARY KEY,x,y,zone,sector,external,peer);
            INSERT INTO place SELECT id,id,id,0,0,0,0 FROM article;
            CREATE TABLE tile(z,x,y,priority,pid);
            INSERT INTO tile VALUES(0,0,0,1,1),(0,0,0,0,2),(2,2,2,0,3);
            """)
            info = dict(
                method=1,
                version=version,
                digest=params["digest"],
                zones=1,
                sectors=1,
                singles=0,
                groups=[[1, 5]],
                regions=[[1, 5]],
                flows=[],
            )
            db.execute("INSERT INTO landscape VALUES(?)", (json.dumps(info),))
            db.commit()
        data = read(database, view="article", id=1)
        assert data["layout"]["places"][1]["zone"] == 0
        assert data["layout"]["groups"][0]["title"] == "İstanbul"
        response = await tile()
        assert response.headers["cache-control"] == "no-store"
        assert [p[-1] for p in response.json()["points"]] == ["Iğdır", "İstanbul"]
        assert (await tile(z=2, x=1, y=1)).json()["points"][0][-1] == "Ankara"
        assert not (await tile(z=2, x=0, y=0)).json()["points"]
        assert (await tile(version="e" * 64)).status_code == 409
        assert (await tile(digest="b" * 64)).status_code == 409
        for query in [dict(z=7), dict(x=1), dict(y=-1), dict(digest="invalid")]:
            assert (await tile(**query)).status_code == 422
        with snapshot.CAPACITY, snapshot.CAPACITY:
            assert (await tile()).status_code == 429
        assert not app.state.wiki.outbound.calls


def test_optional_layout_build(database):
    pytest.importorskip("igraph")
    pytest.importorskip("numpy")
    from scripts.layout_atlas import publish

    output = database.with_name("map.sqlite")
    publish(database, output)
    assert "layout" not in read(database)
    layout = read(output)["layout"]
    assert layout["zones"] >= 2 and layout["singles"] >= 1
    assert sum(group["size"] for group in layout["groups"]) == 5
    with pytest.raises(FileExistsError):
        publish(database, output)
    with pytest.raises(ValueError, match="web roots"):
        publish(database, import_atlas.Path("dist/unsafe.sqlite"))
    copy = database.with_name("repeat.sqlite")
    publish(database, copy)
    assert read(copy)["layout"] == layout
    assert layout["method"] == 2 and len(layout["centers"]) == layout["zones"]
    assert "evidence" not in layout["groups"][0]
    extra = database.with_name("evidence.sqlite")
    publish(database, extra, database.parent)
    assert all(g["evidence"] == [] for g in read(extra)["layout"]["groups"])
    assert (
        read(extra, view="article", id=1)["items"] == read(database, view="article", id=1)["items"]
    )


def test_layout_category_provenance_and_support(database):
    np = pytest.importorskip("numpy")
    from scripts.map_evidence import eligible_categories, profiles

    meta = read(database)["meta"]
    with closing(sqlite3.connect(database)) as db:
        assert eligible_categories(db, database.parent, meta) == {10: "Q123"}
        with pytest.raises(ValueError, match="match snapshot"):
            eligible_categories(
                db, database.parent, {**meta, "sources": {**meta["sources"], "page": "bad"}}
            )
        db.execute("DELETE FROM member")
        # Five of ten vs five of twenty is exactly the minimum lift.
        db.executemany(
            "INSERT INTO member VALUES (?,?)",
            [(p, c) for c in (10, 12, 13, 14, 15) for p in range(1, 6)] + [(11, 12), (1, 20)],
        )
        zones = np.repeat([0, 1], 10)
        lookup = np.arange(21) - 1
        categories = {10: "Q123", 12: None, 13: None, 14: None, 15: None, 20: None}
        assert profiles(db, lookup, zones, categories) == [
            [[10, 5, 5, "Q123"], [13, 5, 5, None], [14, 5, 5, None]],
            [],
        ]
        lookup[1] = -1
        with pytest.raises(ValueError, match="Unknown category member"):
            profiles(db, lookup, zones, categories)


def test_layout_prominence_counts_internal_links_only():
    pytest.importorskip("igraph")
    np = pytest.importorskip("numpy")
    from scripts.layout_atlas import prominence

    edges = np.array([[0, 1], [1, 0], [2, 1], [0, 3]])
    assert prominence(edges, np.array([0, 0, 0, 1])).tolist() == [1, 4 / 3, 0, 0]
