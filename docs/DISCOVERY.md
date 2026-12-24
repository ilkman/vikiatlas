# Phase 2 · Contributor Discovery Center

Local review on 24 December 2026, based on the [foundation merge](https://github.com/ilkman/vikiatlas/commit/65e5459). See [research](RESEARCH.md) for the selection rules and [validation](VALIDATION.md) for regression results. Turkish Wikipedia is the only project. The tool presents evidence for an editor to check. It cannot determine whether a claim is true, whether a source supports it, or whether a subject should have its own article.

## Working application

[Home](screenshots/home.png) · [Mobile](screenshots/phone.png) · [Red-link evidence](screenshots/red.png) · [Category filter, dark](screenshots/dark.png) · [Atlas](screenshots/atlas.png)

These are screenshots of the local production build in Edge using real public API responses acquired at about 18:55 UTC. The browser displayed local time (UTC+02). They are historical illustrations. The atlas includes a shortened [İstanbul excerpt](https://tr.wikipedia.org/w/index.php?oldid=38850802) by Turkish Wikipedia contributors under CC BY-SA 4.0. The panorama by Juraj Patekar is cropped and shaded in the dashboard. See [credits and reuse terms](../frontend/public/THIRD_PARTY.md).

## Evidence audit

The spot check used fixed revision reads with only content and IDs, separate backlink, category, title and redirect queries, and full parses. Live report and search membership can change between requests. The app links to both the observed revision and a query that checks the current record. The time records retrieval, not the last update of a wiki index.

| Path | Independently observed evidence | What remains for the editor |
| --- | --- | --- |
| Additional citations | [Ökaryot 36778473](https://tr.wikipedia.org/w/index.php?oldid=36778473) included Ek kaynak gerekli. [Örümcek 38807249](https://tr.wikipedia.org/w/index.php?oldid=38807249) included that template and [Kategori:Örümcekler](https://tr.wikipedia.org/wiki/Kategori:Örümcekler). The combined query returned that article. | Check which claims need support. A citation count or a match in the article text cannot establish reliability. |
| Inline citation | [Wayback Machine 38791068](https://tr.wikipedia.org/w/index.php?oldid=38791068) used Kaynak belirt. [Otorite kontrolü 38310080](https://tr.wikipedia.org/w/index.php?oldid=38310080) used [cn](https://tr.wikipedia.org/wiki/Şablon:Cn), which resolves to the same template. | Locate the marked text and check the claim. Nested templates and aliases may not have a literal canonical name in the source. |
| Style | [Karadeniz Bölgesi 37921855](https://tr.wikipedia.org/w/index.php?oldid=37921855) contained Düzenle. | Check the local style guide and the reason for the tag. |
| Orphans | [Çerkeshöyük 36835747](https://tr.wikipedia.org/w/index.php?oldid=36835747) had Öksüz and an independent [direct backlink check](https://tr.wikipedia.org/w/api.php?action=query&list=backlinks&bltitle=Çerkeshöyük&blnamespace=0&blfilterredir=nonredirects&bllimit=2&format=jsonfm) returned no results. Two of 12 tagged candidates had conflicting links and were suppressed, including [Baltika](https://tr.wikipedia.org/w/index.php?curid=1536156) linked from [Rusya birası](https://tr.wikipedia.org/w/index.php?curid=4711134) and [Horus'un dört oğlu](https://tr.wikipedia.org/w/index.php?curid=3274557). | Links through other titles, indirect navigation and index delay can change the conclusion. Only add contextual links in relevant articles. |
| Uncategorized | [Tarafgirlik 37824220](https://tr.wikipedia.org/w/index.php?oldid=37824220) appeared in the report. An independent [category lookup](https://tr.wikipedia.org/w/api.php?action=query&titles=Tarafgirlik&prop=categories&clprop=hidden&format=jsonfm) returned none. | Check current categories, including template additions. Hidden maintenance categories do not count as visible topic categories. |
| Missing titles | [Ankara 38866186](https://tr.wikipedia.org/w/index.php?oldid=38866186) explicitly linked ODTÜ Ormanları and Tabiat Tarihi Müzesi. [Both exact titles](https://tr.wikipedia.org/w/api.php?action=query&titles=ODTÜ%20Ormanları%7CTabiat%20Tarihi%20Müzesi&redirects=1&format=jsonfm) were missing. | **Possible false positive for article creation.** [Search](https://tr.wikipedia.org/w/index.php?title=Special:Search&search=Tabiat+Tarihi+Müzesi&fulltext=1) also found [an MTA museum article](https://tr.wikipedia.org/w/index.php?curid=2983407) and a [general article](https://tr.wikipedia.org/w/index.php?curid=2633183). Check the intended destination. A repair may suffice. No creation shortcut is offered. |

Topic search may match incidental mentions. A category filter checks direct membership only. The uncategorized report cannot sensibly require membership in a visible topic category. Red links use one referring article, with no global source count. No information is available here about editorial priority, reader demand, deleted content, independent source availability, or completeness of a topic.

## Explorer comparison

The [unchanged dated fixture](../frontend/public/data/istanbul.json) and new İstanbul observation share [revision 38850802](https://tr.wikipedia.org/w/index.php?oldid=38850802). The old sample included Wayback Machine and ISO 3166. Neither survived the new selection. The new list includes Haliç, Marmara Denizi and Konstantinopolis Surları. An explicit lead filter isolates 18 neighbors. Both samples have 25 nodes. The directed count changed from 90 to 124 because selection and live tables change. More edges do not prove better relevance.

Separate full-revision parses confirmed all 20 sampled outgoing center links for İstanbul (requested through İstanbul (şehir)), 19 for [Ankara](https://tr.wikipedia.org/w/index.php?oldid=38866186) and 22 for [Galata Kulesi](https://tr.wikipedia.org/w/index.php?oldid=38633670). This check covers 61 outgoing records, excluding peer and inbound-only records. No neighbor redirect was encountered in these samples. The offline suite covers redirects and revision drift. Galata Kulesi still had inbound titles such as 1348 and 25 Temmuz. Index links can be incidental. The lead-only view offers a narrower alternative. The lexical prefilter can miss complex markup and does not identify every template-generated relationship.

## Local measurements

One successful `python -m scripts.check_live --discovery` run from 19:02:47 to 19:02:58 UTC, Python 3.14.4, Windows. Times include FastAPI via ASGI transport and provider latency on misses. The script spaces successive discovery reads. It compares cached bodies and checks that repeats make no upstream calls. No load test was run against Wikimedia.

| Read | Cold | Result |
| --- | ---: | --- |
| Prefix | 308.3 ms | 8 hits |
| İstanbul graph | 1,393.1 ms | 25 pages, 124 edges, 3,362 bytes |
| Additional citations | 223.7 ms | 12 rows, 1,123 bytes |
| Inline citations / style | 218.2 / 205.1 ms | 12 / 12 rows |
| Orphan / uncategorized | 228.5 / 182.5 ms | 10 / 10 rows |
| İstanbul phrase / Örümcekler category | 220.6 / 208.5 ms | 12 / 1 rows |
| Ankara red links | 782.9 ms | 2 rows, 345 bytes |

14 provider attempts in all. Warm graph median/p95 was 0.59/1.57 ms. Warm citation feed median/p95 was 1.22/1.44 ms (30 repetitions each, nearest rank). One earlier category call returned a sanitized 502. A single independent recheck and the subsequent full run succeeded. Cause unknown. No production latency or availability estimate follows. Python gzip measured JS 137,389 and CSS 9,005 bytes. Images and fonts are separate.

A separate offline Edge check at 1366×840 switched views 31 times after fonts loaded. Discard the first pair and measure from programmatic button click through two animation frames. At 25 nodes and 90 archived edges the graph/list p95 was 9.1/12.2 ms. At 25 nodes and 600 synthetic directed edges it was 12.5/8.9 ms. These timings include frame scheduling. The collapsed dense list mounts no evidence anchors. Opening one row mounts 48. A full-wiki browser graph is outside the design. Reconsider rendering technology only with measured larger workloads.

See [validation](VALIDATION.md) for regression and independent review, [research](RESEARCH.md) for conventions and [architecture](ARCHITECTURE.md) for limits and data flow.
