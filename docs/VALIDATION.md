# Local validation · 24 December 2026

## Repository checks

The [development guide](DEVELOPMENT.md) describes the offline suite and its scope. The repository checks add 12 pytest cases for accidental private paths, key material, link resolution, missing files and unreferenced build assets. The browser suite adds a source-link check for the desktop footer and mobile help dialog. Earlier counts below describe the application at each milestone.

A separate read-only review assessed both languages, evidence, data handling, contributor workflows and hosting readiness. It found ambiguous filter instructions and incomplete artifact checks. Both READMEs now name the supported tasks. Hosted verification checks the entry point, referenced assets and exact checkout URL. A local dirty checkout was rejected in hosted mode. Public reachability of the matching source remains an operator check.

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
