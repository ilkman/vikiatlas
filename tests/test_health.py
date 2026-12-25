"""Synthetic article research cases. No network, wiki recordings or credentials."""

import asyncio

import httpx
import pytest

from backend.main import app
from backend.mediawiki import MediaWiki, Problem
from backend.references import bounded_markup, doi, inspect_source, isbn


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.fixture
async def api():
    requests, results = [], []

    async def upstream(request):
        assert request.method == "GET"
        assert request.url.scheme == "https"
        assert request.url.host in {
            "tr.wikipedia.org",
            "en.wikipedia.org",
            "de.wikipedia.org",
            "www.wikidata.org",
        }
        assert request.url.path == "/w/api.php"
        assert request.url.params["maxlag"] == "5"
        assert "github.com/ilkman/vikiatlas" in request.headers["user-agent"]
        assert not {"cookie", "authorization", "x-forwarded-for"}.intersection(request.headers)
        requests.append(request)
        await asyncio.sleep(0)
        data = results.pop(0)
        if isinstance(data, httpx.Response):
            return data
        return httpx.Response(200, json=data, headers={"set-cookie": "sample=x; Path=/"})

    async with (
        httpx.AsyncClient(transport=httpx.MockTransport(upstream)) as client,
        httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as local,
    ):
        app.state.wiki = MediaWiki(client)
        yield local, results, requests


def page(title="İzmir", text="", id=10, **extra):
    return dict(
        ns=0,
        pageid=id,
        title=title,
        lastrevid=11,
        pageprops={"wikibase_item": "Q1"},
        revisions=[
            dict(
                revid=11,
                timestamp="2026-01-02T03:04:05Z",
                size=len(text.encode()),
                sha1="visible",
                slots={"main": {"content": text, "contentmodel": "wikitext"}},
            )
        ],
        **extra,
    )


def query(*pages, **extra):
    return dict(batchcomplete=True, query=dict(pages=list(pages), **extra))


def entity(foreign=True):
    links = {"trwiki": {"site": "trwiki", "title": "İzmir"}}
    if foreign:
        links["enwiki"] = {"site": "enwiki", "title": "Izmir"}
    return {"entities": {"Q1": dict(id="Q1", type="item", lastrevid=20, sitelinks=links)}}


def test_literal_reuse_groups_ambiguity_and_partial():
    text = """<!--<ref>Example</ref>--><nowiki><ref>X</ref></nowiki>
    <ref name="a"/><ref name="a" group="note">Note</ref>
    <ref name=a>{{kitap kaynağı|başlık=Bir|isbn=0-8044-2957-X|tarih=2002}}</ref>
    <ref name="a" group="note" /><ref>Note</ref>
    <ref name=invalid/><ref name=42>Invalid</ref>
    <ref name=b>{{cite web|doi=10.1000/test}}</ref><ref name=b>Other</ref><ref name=b/>
    <ref>{{cite web|title=One|başlık=Two}}</ref><ref>open"""
    data = inspect_source(text, True, set())
    assert data["partial"] and data["ref_count"] == 11
    refs = data["references"]
    assert refs[0]["reuse"] == 3 and refs[3]["reuse"] == 2
    assert refs[2]["isbn"] == "9780804429573"
    assert refs[4]["duplicate"] == 2
    assert all(r["unchecked"] for r in refs[5:])
    assert not any(r.get("missing_title") or r.get("doi") for r in refs[5:])


def test_no_finding_for_hidden_ambiguous_or_conditional_source():
    text = """{{#if:|<ref>{{cite web}}</ref>|none}}
    <includeonly><ref>{{cite book}}</ref></includeonly>
    <ref>{{cite web|title=192.0.2.1|doi=not-a-doi}}</ref>
    <ref>{{cite book|isbn=123}}{{cite web}}</ref>
    {{Güncelle}}"""
    result = inspect_source(text, True, set())
    assert not result["markers"]
    assert result["partial"] and result["ref_count"] == 2
    assert all(r["unchecked"] and not r.get("missing_title") for r in result["references"])
    assert "192.0.2.1" not in str(result)


def test_bounded_source_and_detail_windows():
    assert not bounded_markup("{{bad" * 2000)
    assert not bounded_markup("[[" * 500)
    assert not bounded_markup("<ref>text" * 1000)
    assert not bounded_markup("İ" * 256001)
    data = inspect_source("== A ==\n<ref>A</ref>\n" * 105, True, set())
    assert data["partial"] and data["ref_count"] == 105 and data["section_count"] == 105
    assert len(data["references"]) == 100 and len(data["sections"]) == 60


@pytest.mark.parametrize(
    ("raw", "value"),
    [
        ("0-306-40615-2", "9780306406157"),
        ("978-0-306-40615-7", "9780306406157"),
        ("0-8044-2957-x", "9780804429573"),
        ("000000000X", None),
        ("9780306406158", None),
        ("1234567890128", None),
        ("abc", None),
    ],
)
def test_isbn(raw, value):
    assert isbn(raw) == value


def test_doi():
    assert doi("https://doi.org/10.1000/Ab.C") == doi("DOI:10.1000/AB.C") == "10.1000/ab.c"
    assert doi("10.123/ABC") is None
    assert doi("10.12345/ABC?secret=1") is None


@pytest.mark.anyio
async def test_current_report_alias_evidence_and_cache(api):
    client, results, requests = api
    text = """{{çoklu sorun|{{Güncelle}}{{Ek kaynak gerekli}}}}
== Kıyı ==
{{kb}}<ref>{{Web kaynağı|url=http://127.0.0.1/secret|arşivurl=x}}{{Ölü bağlantı}}</ref>"""
    p = page(
        text=text,
        templates=[
            dict(ns=10, title="Şablon:" + t)
            for t in ["Güncelle", "Ek kaynak gerekli", "Kaynak belirt", "Ölü bağlantı"]
        ],
        categories=[
            dict(ns=14, title="Visible", hidden=False),
            dict(ns=14, title="Hidden", hidden=True),
        ],
        images=[dict(ns=6, title="Dosya:Example")],
        links=[dict(ns=0, title="Iğdır")],
    )
    data = query(p, redirects=[{"from": "İl", "to": "İzmir"}])
    data["continue"] = {"plcontinue": "sample", "continue": "||"}
    results.append(data)
    path = "/api/article?title=il"
    a, b = await asyncio.gather(
        client.get(path, headers={"authorization": "Example"}), client.get(path)
    )
    assert a.status_code == 200 and a.json() == b.json() == (await client.get(path)).json()
    assert a.headers["cache-control"] == "no-store" and len(requests) == 1
    assert requests[0].url.params["titles"] == "İl"
    row = a.json()
    assert row["redirected_from"] == "İl" and row["categories"] == ["Visible"]
    assert row["clipped"] == ["links"] and row["links"] == ["Iğdır"]
    assert [s["section"] for s in row["markers"]] == [0, 0, 1]
    ref = row["references"][0]
    assert ref["dead"] and ref["archive"] and ref["missing_title"]
    assert "secret" not in a.text and "sha1" not in a.text
    assert row["revision"] == 11 and row["fetched_at"].endswith("Z")


@pytest.mark.anyio
@pytest.mark.parametrize(
    "case", ["hidden", "slot", "sha1", "ambiguous", "size", "wrong", "drift", "extra"]
)
async def test_reject_inconsistent_reports(api, case):
    client, results, _ = api
    p = page(text="private")
    rev = p["revisions"][0]
    if case == "hidden":
        rev["suppressed"] = True
    if case == "slot":
        rev["slots"]["main"]["texthidden"] = True
    if case == "sha1":
        rev.pop("sha1")
    if case == "ambiguous":
        p["pageprops"]["disambiguation"] = ""
    if case == "size":
        rev["size"] = 10
    if case == "wrong":
        p["title"] = "Other"
    if case == "drift":
        p["lastrevid"] = 13
    results.append(query(p, page()) if case == "extra" else query(p))
    r = await client.get("/api/article?title=İzmir")
    assert r.status_code in {404, 502} and "private" not in r.text
    assert not app.state.wiki.cache


@pytest.mark.anyio
async def test_sitelink_join_and_separate_property_time(api):
    client, results, requests = api
    snak = dict(
        property="P18", datatype="commonsMedia", snaktype="value", datavalue={"value": "A.jpg"}
    )
    claim = dict(rank="normal", id="Q1$abc", mainsnak=snak)
    results.extend(
        [
            entity(),
            query(page("Izmir", id=23)),
            {
                "claims": {
                    "P18": [claim, {**claim, "rank": "deprecated"}, {**claim, "id": "Q2$abc"}]
                }
            },
        ]
    )
    data = (await client.get("/api/article/compare?item=Q1&edition=enwiki")).json()
    assert data["other"]["id"] == 23 and data["other"]["project"] == "enwiki"
    assert data["images"] == ["A.jpg"] and data["images_at"] >= data["fetched_at"]
    assert [r.url.host for r in requests] == [
        "www.wikidata.org",
        "en.wikipedia.org",
        "www.wikidata.org",
    ]


@pytest.mark.anyio
async def test_cross_project_mismatch_and_absent_sitelink(api):
    client, results, _ = api
    path = "/api/article/compare?item=Q1&edition=enwiki"
    p = page("Izmir")
    p["pageprops"]["wikibase_item"] = "Q2"
    results.extend([entity(), query(p), entity(False), {"claims": []}])
    assert (await client.get(path)).status_code == 502
    data = (await client.get(path)).json()
    assert data["other"] is None and data["sitelink"] is None and data["images"] == []


@pytest.mark.anyio
async def test_no_external_targets_or_redirects(api):
    client, results, requests = api
    for suffix in (
        "?title=a%7Cb",
        "/compare?item=Q1&edition=http://localhost",
        "/compare?item=Q1%7CQ2&edition=enwiki",
        "/survey?ids=0",
        "/survey?ids=1&ids=1",
        "/survey?" + "&".join(f"ids={i + 1}" for i in range(26)),
    ):
        assert (await client.get("/api/article" + suffix)).status_code == 422
    assert not requests
    results.extend(
        [
            httpx.Response(302, headers={"location": "http://127.0.0.1/"}),
            httpx.Response(200, content=b" " * 1048577),
            httpx.Response(503, headers={"retry-after": "30"}),
        ]
    )
    path = "/api/article?title=İzmir"
    for status in (502, 502, 503, 503):
        assert (await client.get(path)).status_code == status
    assert len(requests) == 3 and not app.state.wiki.cache
    with pytest.raises(Problem):
        await app.state.wiki.read()


@pytest.mark.anyio
async def test_survey_current_id_partial_visibility(api):
    client, results, requests = api
    p = page(id=1, templates=[dict(ns=10, title="Şablon:Güncelle")])
    q = page(id=2)
    q["revisions"][0]["texthidden"] = True
    path = "/api/article/survey?ids=2&ids=1"
    results.extend([query(page(id=3)), query(p, q)])
    assert (await client.get(path)).status_code == 502
    data = (await client.get(path)).json()
    assert data["partial"] and data["pages"] == [
        {"id": 1, "title": "İzmir", "revision": 11, "tags": ["Güncelle"]}
    ]
    assert requests[-1].url.params["pageids"] == "1|2"
    assert "content" not in requests[-1].url.params["rvprop"]
