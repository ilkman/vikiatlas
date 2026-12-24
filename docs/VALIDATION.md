# Local validation · 24 December 2026

## Environment and scope

Initial checkout was main at bf16ee8, containing README and the AGPL license, with origin set to [ilkman/vikiatlas](https://github.com/ilkman/vikiatlas). Windows, PowerShell 7.7, Python 3.14.4, Node 24.14.1 and npm 11.11.0. Docker and the MariaDB CLI were absent. This pilot needs neither. A local virtual environment and lockfile-based npm install were used. Tests exercised the built frontend through FastAPI on loopback. No credential, Toolforge login or deployment was needed.

## Results

| Check | Observation |
| --- | --- |
| Python | Installed runtime/development pins resolved in the virtual environment. pip check, Ruff lint and format passed. 19 pytest cases passed including invalid input, Turkish search, pagination, coalescing, TTL, errors, pressure, retry, bounded continuation, inconsistent page identity and graph bounds. |
| Frontend | Clean npm ci, Prettier, 10 Vitest cases, strict TypeScript and Vite production build passed. Malformed graphs and invalid pagination are rejected before rendering. |
| Dependencies | npm audit and pip-audit on the locked packages reported no known vulnerabilities at check time. The CI actions are pinned to full release commits. These checks cover known advisories and do not establish the absence of security issues. |
| Browser | 5 Playwright scenarios passed in headless Edge against the built app. Routes were intercepted for deterministic navigation, keyboard, filters, list, camera, language, theme, persistence, mobile focus, archive and errors. Axe returned no violations on the tested desktop graph in either theme. |
| Live browser | Started on İstanbul, typed ankara, selected Ankara and opened its Türkiye neighbor. Confirmed real API results and recentering. The samples had 90, 108 and 51 directed links respectively, each across 25 articles. Also checked backend responses for İzmir and Galata Kulesi, a redirect and namespace exclusion. |
| Layout | Inspected desktop 1440×900, 1280×720, 1024×768 and phone 390×844 during development. Verified corrected light and dark startup, mobile inspector dismissal and text-list alternative. |

## Measurements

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

## Independent review

A separate read-only reviewer inspected implementation and dependencies, reproduced a malformed upstream failure with mock transport and checked the recorded graph using Graphology. The fixture contained 14 mutual, 6 outgoing and 4 incoming neighbors. Its 38 directed center links and 52 directed peer links reconcile to 90. The reviewer did not access Wikimedia or run browser tests. The implementer made and verified the following changes.

| Finding | Resolution and evidence |
| --- | --- |
| A whitespace-only change after searching could leave results loading | Restart the debounced request for changed raw input. Playwright covers trailing space, paging and keyboard selection. |
| Malformed successful provider payloads could generate HTTP 500 or poison cache | Validate inside the cache loader, return sanitized 502 on malformed fields. pytest covers malformed and subsequent valid responses. |
| Mobile sheet did not isolate focus, shortcut could activate hidden search | Use modal dialog semantics, restore focus and ignore the shortcut during dialogs. Playwright checks Escape, focus and slash. |
| Dense batch could truncate or hide a warning on mobile | Bound the additional continuation to one, preserve partial status in footer and help. pytest exercises a continuation. A naturally truncated live case was not observed. |
| Share URLs could propagate unrelated parameters, history text lacked browser caveat | Strip the query and explain browser history in both locales. Inspected in code. |
| Low-contrast direction icons and overridden center glyph size | Darker icon colors, explicit center size, pre-paint sizing and theme. Reviewed desktop render and reran axe. |

## Unverified items

- Toolforge Linux buildpack behavior, actual quotas, proxy logging, restart and rollback. The hosted CI result is recorded independently on the GitHub pull request.
- Real screen reader workflows, touch devices, Safari and Firefox, accessibility conformance and participant outcomes. Review dense labels, very long titles, low-height screens and high zoom with contributors.
- Accuracy of the sampling heuristic for typical editorial work. Template links including Wayback Machine can rank highly. Verify unchanged links against a larger independently selected set. Concurrent wiki edits can affect observations.
- Production load, provider outages, security assessment and public readiness of the exact source URL. No test establishes full wiki coverage.
- MariaDB migrations, replica joins, EventStreams handling, OAuth and collaborative state are future scope. Track these through the [roadmap](ROADMAP.md).
