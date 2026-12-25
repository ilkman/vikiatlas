# Local validation · 25 December 2026

## Phase 5 · Article research

Selected ten Turkish articles across science, computing, geography, architecture, literature and industry. The panel deliberately includes known requests, assessments, a stub, long pages and Turkish initial letters. On 25 December 2026 around 00:24 UTC, we compared each report with a separate parse at the same oldid, checking page ID, revision, raw ref starts, heading samples and template records. A separate current ten-ID batch reproduced the maintenance tags, excluding assessments by design. These are bounded cross-checks against the same provider. They cannot establish rendered-note completeness or editorial actionability.

| Turkish revision | Literal ref starts | Observation |
| --- | ---: | --- |
| [Ferrari](https://tr.wikipedia.org/w/index.php?oldid=37285474) | 6 | One general and two inline requests, one named call |
| [İşletim sistemi](https://tr.wikipedia.org/w/index.php?oldid=38566646) | 8 | Two citation locations and Güncelle, including the Çoklu sorun wrapper |
| [Linux](https://tr.wikipedia.org/w/index.php?oldid=38865682) | 40 | Lowercase inline marker, three named calls |
| [Kimya](https://tr.wikipedia.org/w/index.php?oldid=38696374) | 79 | Explicit dead-link tag, four identifier fields |
| [Galata Kulesi](https://tr.wikipedia.org/w/index.php?oldid=38633670) | 234 | Seçkin madde, four identifiers in the sample versus twelve raw fields |
| [Koşma](https://tr.wikipedia.org/w/index.php?oldid=38701319) | 88 | Kaliteli madde, explicit dead-link tag and eight identifier fields |
| [Mavi Mağara](https://tr.wikipedia.org/w/index.php?oldid=38716743) | 1 | Generic Taslak |
| [İstanbul](https://tr.wikipedia.org/w/index.php?oldid=38850802) | 346 | Index hit for Ölü bağlantı. Five literal occurrences, none localized in the returned reference window |
| [İzmir](https://tr.wikipedia.org/w/index.php?oldid=38856190) | 141 | 18 matched calls in the detail window, 47 self-closing tags in source |
| [Iğdır](https://tr.wikipedia.org/w/index.php?oldid=38674826) | 102 | 36 matched calls in the detail window, 38 self-closing tags in source |

All ten counts matched, totaling 1,045 starts. Only 622 rows fit the detail windows. No extra positive template type surfaced in the checked cases. Across the ten sources, a separate parameter scan found 38 nonempty DOI or ISBN fields versus 27 returned identifiers. Raw fields may be outside references or invalid. The difference cannot estimate an error rate. A file count includes icons such as the Commons logo on Ferrari. Treating every file as editorial imagery would give false positives.

Before correction the reader missed two nested requests on İşletim sistemi and dropped visible categories carrying hidden=false. Ferrari subsequently returned 12 visible memberships. Independent read-only engineering, integrity, security and usability reviews exposed a mistaken ISBN-10 X weight, ambiguous names, conditional examples, costly unbalanced input, independent P18 timing, self-comparison, unequal chart scales, stale filters and mobile menu issues. Corrections include conservative preflight bounds, suppressing ambiguous matches, separate timestamps, a shared chart maximum and narrower navigation. Synthetic cases exercise malformed input, failures, suppressions, stale results and title drift. No participant study or systematic source reliability review has occurred.

On the [same item](https://www.wikidata.org/w/index.php?oldid=2583986520) the [English](https://en.wikipedia.org/w/index.php?oldid=1392420087) and [German](https://de.wikipedia.org/w/index.php?oldid=272732138) Ferrari comparisons returned 35 and 23 headings and 265 and 29 ref tags. English details were partial. A separate map check matched 25 of 25 snapshot page identities on the Ferrari neighborhood, with six tagged pages and eight page/template pairs. Three had Kaynak belirt, two Ek kaynak gerekli and three Ölü bağlantı. The center and neighbors were selected from the 1 December snapshot. The current checks cannot reconstruct that date.

One local [article check](DEVELOPMENT.md#explicit-live-checks) on Windows with Python 3.14 returned 4,095 bytes in 473 ms cold. The local p95 was 1.39 ms over 30 hits with one total provider read. Two separate cold comparison responses took 1,154 and 850 ms. Combined local production assets measured 154,703 JS and 15,382 CSS bytes with Python gzip. Headless Edge replayed dated observations at 320, 390, 1,024 and 1,440 CSS pixels. Fourteen views across both themes and languages had no axe violations or horizontal shell overflow. Screen readers, physical devices, hostile worst-case parser cost and production latency remain unverified.

## Repository checks

The [development guide](DEVELOPMENT.md) describes the offline suite and its scope. The repository checks add 12 pytest cases for accidental private paths, key material, link resolution, missing files and unreferenced build assets. The browser suite adds a source-link check for the desktop footer and mobile help dialog. Earlier counts below describe the application at each milestone.

A separate read-only review assessed both languages, evidence, data handling, contributor workflows and hosting readiness. It found ambiguous filter instructions and incomplete artifact checks. Both READMEs now name the supported tasks. Hosted verification checks the entry point, referenced assets and exact checkout URL. A local dirty checkout was rejected in hosted mode. Public reachability of the matching source remains an operator check.

## Phase 4 · Snapshot network

The results below describe the original snapshot index. See the [map evaluation](VISUALIZATION.md) for the subsequent layout build, coverage and browser comparison.

Local observations on 24 December 2026 using Windows, Python 3.14.4, Node 24.14.1 and headless Edge. See the [runbook](NETWORK.md) and [research](RESEARCH.md#phase-4-data-and-scale). This is a dated structural graph. It gives no guarantee of a complete, simultaneously consistent encyclopedia.

### Input and reconciliation

The [1 December 2026 trwiki export](https://dumps.wikimedia.org/trwiki/20261201/) passed the [published manifest](https://dumps.wikimedia.org/trwiki/20261201/trwiki-20261201-sha1sums.txt) checks. Acquisition recorded at 21:17:41 UTC on 24 December for the audited build. Input generation `c9979238a48569631994ef24823d45cf65b7eec14f0bd54d46bfdf9d43e32067`. Sizes in bytes, using gzip trailers for these individual files below 4 GiB.

| SQL table | Compressed | Expanded |
| --- | ---: | ---: |
| page | 111,683,093 | 422,852,775 |
| redirect | 4,727,794 | 17,139,850 |
| linktarget | 117,011,244 | 494,176,906 |
| pagelinks | 358,856,485 | 2,237,046,675 |
| page_props | 22,456,903 | 101,707,856 |
| categorylinks | 129,267,562 | 929,234,502 |
| Total | 744,003,081 | 4,202,158,564 |

Of 1,050,916 namespace-zero pages, 339,023 were redirects, including 304 without an eligible destination. The remaining **711,893** pages include non-redirect mainspace records regardless of official article-count criteria. There were 11,270,108 linktarget rows across namespaces and 6,310,817 retained category memberships.

| First matching pagelinks outcome | Rows |
| --- | ---: |
| Input | 110,154,081 |
| Other source namespace | 38,114,383 |
| Absent or excluded source | 346,045 |
| Other target namespace | 2,039,278 |
| Unavailable target ID | 0 |
| Title without page match | 12,215,246 |
| Unresolved redirect | 231 |
| Self-link after resolution | 10,782 |
| Eligible before deduplication | 57,428,116 |
| Duplicate ordered pairs removed | 281,979 |
| Distinct directed links | **57,146,137** |

1,255,633 retained pairs required redirect resolution. Both degree sums and the matrix sum matched the edge count. 28,508 articles had zero observed incoming edges, including 143 with no edges either way. These are counts in the index only. The 12 anchor groups account for 202,296 pages. The remaining 509,597 show the limits of this method for topic discovery. Independent builds produced the same SHA-256 over ascending page ID and group ID pairs, `e35470ab6b089cfb7e16cfd3ab62f72b073dee8bd8bd9f6be82eff0351584b80`.

The [offline audit](../scripts/audit_atlas.py) independently decoded the corresponding source tables using a separate CSV parser and joins. All 14,021 direct and 332 redirect-resolved outgoing pairs agreed for 26 named articles and six 90–500-byte pages. No omitted or extra pairs, differing first aliases or source title/revision mismatches in that panel. It includes Turkish case distinctions, biographies, science, sports and navigation-heavy candidates. SQL cannot establish template origin or prose authorship. This does not test the separate live explorer’s lead scanner.

707,245 distinct item IDs were observed. The first 100 mapped pages in ID order with ID divisible by 4,093 matched the independent page property join. Two [Wikibase](https://www.mediawiki.org/wiki/Wikibase/API) batches at 21:18 UTC matched 100/100 exact trwiki sitelink titles. This systematic sample cannot establish all joins or historical sitelink state.

### Costs and limits

One full measured run including both digest checks took 461.66 seconds. Pagelinks staging took 196.71 seconds (about 560,000 rows/s). Index publication took 138.75 seconds. Peak importer working set from Windows process counters was 299,171,840 bytes. Stage and serving files measured 1,623,535,616 and 1,874,993,152 bytes respectively, including indexes. These figures exclude additional temporary sort space and OS file caches. They do not predict hosted performance.

[ASGI benchmark](../scripts/benchmark_atlas.py), one warmup then 30 requests per operation, nearest-rank p95. Provider mock rejects every outbound call. Simulated 45 radar admissions and 22 attempts, verified the next radar attempt was capped, then observed zero additional provider calls or admissions over 186 local reads. This tests isolation of counters only. Existing concurrent live modules can still wait on one HTTP gate, shared cooldown or a full loader queue. Require mixed-load tail latency, 429 rates and fairness measurements before hosting.

| Query | p95 ms | JSON bytes | Offline gzip bytes |
| --- | ---: | ---: | ---: |
| Overview | 5.62 | 2,427 | 1,382 |
| İstanbul group | 4.08 | 5,511 | 2,258 |
| Prefix | 3.59 | 6,638 | 2,454 |
| 48 neighbors | 5.55 | 11,786 | 3,479 |
| Mutual | 7.01 | 4,886 | 2,036 |
| İstanbul to Ankara | 4.90 | 3,000 | 1,524 |

Offline gzip is a comparison, not observed transport compression. Python gzip of the local bundle measured 153,526 bytes total JavaScript and 11,333 bytes CSS. The network module loads separately. Fonts and imagery are additional.

[Synthetic comparison](../scripts/benchmark_render.mjs) with three segments per node, identical spiral coordinates, one initial draw per case, then 20 pan updates including two animation frames. WebGL includes context setup and finish. First desktop SVG case includes a cold start. Values are milliseconds, with 100 layout repetitions per case.

| Viewport width | Nodes | Layout SVG / GL | Draw SVG / GL | Pan p95 SVG / GL |
| --- | ---: | ---: | ---: | ---: |
| 1366 | 25 | 0.016 / 0.009 | 81.8 / 10.4 | 11.7 / 8.4 |
| 1366 | 250 | 0.035 / 0.033 | 4.6 / 6.0 | 8.4 / 8.5 |
| 1366 | 1,000 | 0.142 / 0.120 | 15.5 / 4.7 | 8.5 / 8.5 |
| 390 | 25 | 0.017 / 0.009 | 4.4 / 5.4 | 8.5 / 8.4 |
| 390 | 250 | 0.034 / 0.032 | 4.1 / 4.3 | 8.4 / 8.4 |
| 390 | 1,000 | 0.128 / 0.118 | 14.7 / 4.5 | 8.4 / 8.5 |

These are primitive rendering costs on one desktop. No labels, picking, real phone GPU, Sigma runtime or force simulation. In the actual application with 24 İstanbul neighbors, graph/list switch p95 over 20 each after one discarded pair was 9.5/8.7 ms at 1366 px and 8.4/8.7 ms at 320 px. Checked widths 1440, 1366, 1024, 820, 390 and 320 px. Axe reported no violations on the tested light overview, dark article and narrow list. Screen readers, physical devices and participant comprehension remain unverified.

### Independent review and follow-up

Separate read-only reviews examined the importer, security, query plans, pagination, aggregate counts and interface. Fixed sparse target IDs conflated with absent titles, unsafe output replacement, static-root placement, ambiguous endpoint arrows, invalid discovery topics, inaccessible truncated labels and crowded dense layouts. The independent raw scan found no unknown target IDs from eligible sources in this dump. The local suite exercises snapshot recovery, synthetic replay, query limits and browser handoffs. It does not establish operational readiness or continuous coverage.

Replay rebuilds all edges in its bounded in-memory fixture, with cost proportional to retained titles plus links times the redirect bound. A production incremental batch would need at least one current-state lookup per distinct affected page or batched equivalent, plus reverse dependencies for moves and invalidations. A high-degree change can approach full-rebuild cost. No measured sustained event rate, reconciliation throughput or approved deployment budget.

## Phase 3 · VikiRadar

Local checks on 24 December 2026 used Python 3.14.4, Node 24.14.1 and headless Edge. See the [method and limits](RADAR.md) and [commands](DEVELOPMENT.md).

| Area | Evidence |
| --- | --- |
| Activity smoke | The opt-in radar check at 20:08:26 UTC read two pages in 542.3 ms. It returned 200 observations (72 edits, 8 creations, 120 deletions) across supported namespaces, 50,778 response bytes and a remaining coverage warning. One additional public revision read verified the pair and returned a preview in 158.0 ms. No content was recorded. |
| Cache and bundle | The same local ASGI run measured 0.91 ms p95 over 30 warm reads, nearest rank, with no additional provider attempts. Python gzip on the phase build measured 144,410 bytes JS and 10,210 bytes CSS excluding fonts and images. |
| Synthetic provider replay | Python processed 100 shuffled batches totaling 10,000 deliveries with 1,000 duplicates. Three forced failures at zero-based batches 7, 42 and 89 were retried against the mock. All 9,000 expected IDs appeared once in sorted results. This exercises the domain path separately from network timing. |
| Synthetic browser model | A second 10,000-record run repeated 1,000 IDs across windows. The reconciliation test checked 9,000 distinct insertions, all three interruption notices and all three clipped gaps, plus a prolonged absence. Separate tests check cached repeats, visibility retirement and stale flags. Neither test establishes continuous coverage. |
| Regression | 81 pytest, 25 Vitest and 15 Playwright cases passed. Tests include shared loaders, pressure, cancellation, invalid fields, hidden records, unsafe text, Turkish casing, exact links, Back, delayed insertion, expiry, retry timing and both older modules. Local dependency audits reported no known vulnerabilities in the pinned packages. |
| Interface | Axe reported no violations on the tested light expanded view and dark mobile queue. Width checks included 1280, 1024, 921, 810, 720, 390 and 320 px with reduced motion. A separate local Edge view at 20:23:54 UTC returned 112 observations. Real screen readers, physical devices, moderation outcomes and sustained p95 event-to-display lag remain unverified. |

### Activity review

An independent read-only review found weak handling of malformed nullable fields, numeric booleans and compressed-response failures. It also found a small-window rate error and a potential double wait on inspection. The fixes tightened validation, error translation, retry timing and the end-to-end deadline, and broadened address screening. The frontend review reproduced a cached response ending an interruption prematurely and stale redirect flags on held rows. Recovery now requires an advancing bound and updates retained metadata. The displayed sample time stays separate from the latest retrieval. Minor flags are disabled for log-only views and long text previews support keyboard scrolling.

These are local observations. No participant study, production load test or hosted service measurement was performed.

## Phase 2 · Contributor Discovery Center

See the [evidence audit and actual screenshots](DISCOVERY.md) for per-task revision checks, an alternate-title false positive, template noise, cost and timing. Tests below ran on Windows with Python 3.14.4 and Node 24.14.1. See the [reproduction steps](DEVELOPMENT.md). The application version is 0.2.0.

| Area | Observed result |
| --- | --- |
| Python | pip check, Ruff check and Ruff format check passed. 39 pytest cases cover API contracts, cache coalescing, rate windows, error handling, sampling, scope, revision drift, cookies, Unicode, incomplete negative evidence and malformed responses. |
| Frontend | Prettier, 21 Vitest cases, strict TypeScript and production Vite build passed. Covered legacy routes, bad data, query encoding and direction parity. |
| Security | npm audit and isolated pip-audit over the pinned requirements returned no known vulnerabilities. Inspected same-origin CSP, no-referrer, GET-only API, fixed destination, identifier handling, safe URL construction, plain text wiki labels and absence of browser-side third-party reads. No production proxy, penetration test or external security certification. |
| Browser | 11 offline Playwright scenarios passed in headless Edge. Covered previous atlas scenarios and discovery flow, filters, Back, loading, cancellation, refresh errors, stale and partial state, title injection, mobile reflow and dense list expansion. |
| Accessibility | Axe returned no violations on the tested views, including the graph in both themes, home, red-link results and an expanded category result. Inspected 1440, 1366, 1280, 1024, 960, 390 and 320 px layouts. Automated width checks included 810 and 720 px. Physical devices, high zoom, screen readers and human comprehension remain unverified. |
| Live | Separate local Edge session with server-side reads and no page requests to third parties. Verified home, Ankara, filtered Örümcekler, dark theme and graph/list evidence. The opt-in script succeeded on a complete run. The old İstanbul archive is unchanged. |

### Independent review and fixes

A separate read-only agent audited the foundation and changes with local files and mock transport. It ran no live or browser checks. The implementer separately exercised real evidence, the UI and accessibility.

| Finding | Resolution |
| --- | --- |
| Invalid category/backlink properties could be mistaken for an empty set. Neighbor evidence could span two revisions. | Require valid arrays and completed negative checks. Reject contradictory identities, existence flags or observed revisions. Mock regressions cover both. |
| Repeated malformed tags blocked the async loop. Decomposed Turkish input failed a filter. | Bound tag recognition and exclude nested opening delimiters. The reviewer measured roughly 131 ms falling to 0.6 ms for a synthetic 40 kB malformed input. Normalize before validating phrases. |
| A hot prefix cache could exhaust all inbound capacity. The shared HTTP client could retain provider cookies. A huge retry header could overflow. | Reserve capacity on both windows, clear provider cookies before each attempt and safely handle excessive delay digits. Offline checks exercised protected reads after 160 search admissions and 70 graph attempts. Separate graph/search requests can interleave while still serializing upstream HTTP. |
| Feed header claimed a match before a result. A tablet search popup could overflow. A recovery button had the wrong destination label and a storage alert lost button semantics. | Show neutral task instructions until evidence is present. Bound popup width, fix the label and use a separate dismissal control. |
| A collapsed dense list mounted all peer evidence. | Mount on expansion and check the number of active anchors. |

Browser inspection separately identified long labels colliding with the center and an accessible name mismatch on an abbreviated title. Repositioned labels, added direction glyphs, exposed the complete focus title and included the abbreviation in the accessible name. Retested with a long Turkish label and a live sample. Extreme label lengths and small screens still favor the text view.

Public accuracy, accessibility and participant gates remain open. No participant study, replica access or wiki write was part of these tests.

## Foundation baseline · preserved for comparison

### Environment and scope

[Foundation](https://github.com/ilkman/vikiatlas/pull/1) on Windows with PowerShell 7.7, Python 3.14.4, Node 24.14.1 and npm 11.11.0. Tests used a Python virtual environment, lockfile-based npm install and the built frontend through FastAPI on loopback.

### Results

| Check | Observation |
| --- | --- |
| Python | Installed runtime/development pins resolved in the virtual environment. pip check, Ruff lint and format passed. 19 pytest cases passed including invalid input, Turkish search, pagination, coalescing, TTL, errors, pressure, retry, bounded continuation, inconsistent page identity and graph bounds. |
| Frontend | Clean npm ci, Prettier, 10 Vitest cases, strict TypeScript and Vite production build passed. Malformed graphs and invalid pagination are rejected before rendering. |
| Dependencies | npm audit and pip-audit on the locked packages reported no known vulnerabilities at check time. The CI actions are pinned to full release commits. These checks cover known advisories and do not establish the absence of security issues. |
| Browser | 5 Playwright scenarios passed in headless Edge against the built app. Routes were intercepted for deterministic navigation, keyboard, filters, list, camera, language, theme, persistence, mobile focus, archive and errors. Axe returned no violations on the tested desktop graph in either theme. |
| Live browser | Started on İstanbul, typed ankara, selected Ankara and opened its Türkiye neighbor. Confirmed real API results and recentering. The samples had 90, 108 and 51 directed links respectively, each across 25 articles. Also checked backend responses for İzmir and Galata Kulesi, a redirect and namespace exclusion. |
| Layout | Inspected desktop 1440×900, 1280×720, 1024×768 and phone 390×844 during development. Verified corrected light and dark startup, mobile inspector dismissal and text-list alternative. |

### Measurements

One opt-in run of `python -m scripts.check_live` with the final local build reached the public API at 2026-12-24 14:27 UTC. Requests passed through the in-process ASGI transport, including real provider latency on misses. Warm reads excluded browser rendering and local TCP. No concurrent traffic or upstream load generation.

| Measurement | Result |
| --- | ---: |
| Prefix search, eight returned hits | 260.4 ms |
| Cold İstanbul graph, revision 38850802 | 1,405.9 ms |
| Graph payload, 25 articles and 90 directed edges | 2,623 bytes |
| 30 warm graph reads, median | 1.03 ms |
| Warm p95 using nearest rank | 1.41 ms |
| Wikimedia requests for search plus graph plus repeats | 4 |
| JS / CSS summed gzip sizes measured with Python | 130,040 / 6,730 bytes |

The two local font files and 119,496-byte Commons thumbnail are separate assets. A cold sample is one observation. There is no production service-level estimate. The checked-in capture has its own timestamp, independent of these checks.

### Independent review

A separate read-only reviewer inspected implementation and dependencies, reproduced a malformed upstream failure with mock transport and checked the recorded graph using Graphology. The fixture contained 14 mutual, 6 outgoing and 4 incoming neighbors. Its 38 directed center links and 52 directed peer links reconcile to 90. The reviewer did not access Wikimedia or run browser tests.

| Finding | Resolution and evidence |
| --- | --- |
| A whitespace-only change after searching could leave results loading | Restart the debounced request for changed raw input. Playwright covers trailing space, paging and keyboard selection. |
| Malformed successful provider payloads could generate HTTP 500 or poison cache | Validate inside the cache loader, return sanitized 502 on malformed fields. pytest covers malformed and subsequent valid responses. |
| Mobile sheet did not isolate focus, shortcut could activate hidden search | Use modal dialog semantics, restore focus and ignore the shortcut during dialogs. Playwright checks Escape, focus and slash. |
| Dense batch could truncate or hide a warning on mobile | Bound the additional continuation to one, preserve partial status in footer and help. pytest exercises a continuation. A naturally truncated live case was not observed. |
| Share URLs could propagate unrelated parameters, history text lacked browser caveat | Strip the query and explain browser history in both locales. Inspected in code. |
| Low-contrast direction icons and overridden center glyph size | Darker icon colors, explicit center size, pre-paint sizing and theme. Reviewed desktop render and reran axe. |

### Unverified items at foundation time

- Toolforge Linux buildpack behavior, actual quotas, proxy logging, restart and rollback. The hosted CI result is recorded independently on the GitHub pull request.
- Real screen reader workflows, touch devices, Safari and Firefox, accessibility conformance and participant outcomes. Review dense labels, very long titles, low-height screens and high zoom with contributors.
- Accuracy of the sampling heuristic for typical editorial work. Template links including Wayback Machine can rank highly. Verify unchanged links against a larger independently selected set. Concurrent wiki edits can affect observations.
- Production load, provider outages, security assessment and public readiness of the exact source URL. No test establishes full wiki coverage.
- MariaDB migrations, replica joins, EventStreams handling, OAuth and collaborative state are future scope. Track these through the [roadmap](ROADMAP.md).
