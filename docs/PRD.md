# Product requirements

**VikiAtlas · Turkish Wikipedia · Discovery, atlas and VikiRadar local pilot**

## Outcome

A contributor should be able to start with a familiar subject, identify a connected page worth reading, understand why the pages are connected, and check the evidence on Wikipedia. Editors can also start from a maintenance task and inspect a source before editing. Shared coordination and outcome tracking are future work. The work belongs to the Wikimedia community. Editorial decisions and publication remain on the wiki.

The main product hypothesis is that understanding a small neighborhood before suggesting a task helps editors choose useful work. This has not been validated with Turkish contributors. The current build tests the data path and interaction model. It makes no claim to quantify content quality.

## People and tasks

The table includes future use cases. F1–F7, D1–D7 and R1–R5 define the local scope. Persistent monitoring, shared lists and hosting remain on the [roadmap](ROADMAP.md).

| Person | Starting question | Successful handoff |
| --- | --- | --- |
| New editor with a topic | Where can I contribute without knowing project jargon? | Understand one link, find a connected article and read its history or sources. |
| Subject specialist | Which pages cover this topic and what might be missing? | Compare neighborhoods, validate a topic gap against existing titles, redirects and sources. |
| Maintainer or patroller | Which recent changes deserve a second look? | Inspect provenance and open the correct revision diff with wiki permissions intact. |
| WikiProject organizer | What can our group address together? | Share a reproducible worklist, avoid duplicate work and retire completed items. |
| Returning contributor | What changed since my last visit? | Reopen a topic, see what is stale and choose what to follow. |

First audience is Turkish-speaking contributors using desktop keyboards, mobile touch or assistive technology. English UI is available for collaborators. Future project support must separate interface locale, content language and source wiki.

## Pilot scope and acceptance

| ID | Behavior | Acceptance |
| --- | --- | --- |
| F1 | Find a mainspace article | After a 350 ms pause, fetch title-prefix suggestions. At most eight per page with previous/next through 80. Keyboard navigation, direct title submission, Turkish dotted İ, empty results and errors work. New input supersedes old requests. |
| F2 | Understand a neighborhood | Resolve the center and show ≤24 sampled neighbors with actual edge evidence. Distinguish outgoing, incoming and mutual relative to the center. Show linked titles and sampled directed counts. Hide self-links, missing targets and non-articles. |
| F3 | Explore without losing context | Activate a node or row to center it. Back, Forward, direct URL and a copy-link action support handoff. Drag, zoom, reset and expand work. Direction filters and the peer-link control update both views and visible counts. |
| F4 | Read and verify | Provide a text alternative listing relative direction and expandable peer details. Show a short attributed extract when available, source article, revision link, timestamp, sampling explanation and archive status. Articles without extracts remain usable. |
| F5 | Resume privately | Save and remove titles on the device. Offer clearable in-memory history of up to 30 unique pages. No registration. Storage failure leaves browsing available. A browser history entry is independent of this list. |
| F6 | Recover | On failed navigation keep the previous labeled graph and offer retry or return. For İstanbul only, allow a visibly archived example. Display partial status if verification is truncated. An isolated page has zero neighbors and navigation remains available. |
| F7 | Operate in either language and theme | Turkish by default. Localized display dates, translated chrome, preserved article spelling, light/dark controls, responsive sheet and keyboard operation. Users can inspect the graph as text at narrow widths. |

A connection means a page link recorded by MediaWiki. A mutual relationship counts as two directed links. Layout distance, color and size do not imply reliability, readership or editorial priority. A page missing from the sample is unknown. A lack of a reverse link in a partial result is inconclusive. The graph excludes red links. Discovery checks exact missing titles separately.

## Phase 2 acceptance

| ID | Contributor outcome | Verification |
| --- | --- | --- |
| D1 | Start with real work | The Turkish home preview makes one feed request and no graph request. Navigate to discovery or the atlas, open old title links, and recover query filters through Back or a fragment URL. |
| D2 | Find a task | Offer Ek kaynak gerekli, Kaynak belirt, Düzenle and Öksüz with phrase or direct category filters, plus a separate uncategorized report and red links from a chosen article. No empty result implies that no work exists. |
| D3 | Check evidence | Every row identifies a trwiki article and revision, acquisition time, reason, current check and Wikipedia handoff. Preserve source spelling, avoid auto-edits and show non-notability guidance before red-link results. Distinguish stale, partial, busy, loading, empty and unavailable states. |
| D4 | Avoid false certainty | Require current template evidence. Suppress conflicting backlinks, visible categories, incomplete negative checks, disambiguation and redirects in maintenance results. Missing targets need parser and direct current evidence. Keep one referring source explicit. |
| D5 | Explore efficiently | Show at most 25 pages, preserve edge directions and filters across list and graph, expose lead-only selection, redirect and incomplete state. Defer peer details until expanded. No reads on view changes. |
| D6 | Share infrastructure fairly | One cold read for maintenance or filters, up to three for red links and four for graph before retries. Protect operation capacity under contention. Keep the existing size and cached latency gates. |
| D7 | Work across devices | Exercise keyboard, 320 px reflow, light and dark themes, both locales, stale refresh and current evidence links. Test without contacting Wikimedia by default. |

The [audit](DISCOVERY.md) distinguishes local acceptance from public rollout. These are contributor-selected worklists. No individual recommendation, priority score or participant success rate is claimed.

## Phase 3 acceptance

| ID | Contributor outcome | Verification |
| --- | --- | --- |
| R1 | Choose a review queue | Separate non-redirect article activity, new articles, repeated article changes, public logs and all supported namespaces. Never infer pending status or contributor risk. |
| R2 | Inspect evidence | Check event time, bot and minor flags, net bytes and exact record. Validate public revision identity, parent and visibility on demand. Treat excerpts as text. Keep actions on Wikipedia. |
| R3 | Follow new arrivals | Share bounded reads, deduplicate IDs, sort late arrivals, expose interruptions and partial windows, expire stale data and stop polling when paused or hidden. Exercise the roadmap replay. |
| R4 | Retain reading position | Hold insertions for explicit acceptance, retire unavailable rows, keep filters in tab memory and support progressive loading, keyboard operation and both languages and themes down to 320 px. |
| R5 | Interpret counts | Show the selected observation interval and acquisition time. Count only retained matching observations. Keep limits, review permissions and coverage uncertainty visible. |

See [VikiRadar](RADAR.md) for selection rules. The production event latency target requires a separate observation study.

## Phase 4 local acceptance

- N1. Open a versioned [network](NETWORK.md) without a provider request. Show dump date, counts, method and uncertainty. Keep every earlier module usable without a database.
- N2. Search articles and resolved aliases, explore ordered groups and observed categories, filter neighbors and inspect directed paths with a visible limit state. Keep every graph destination available as text.
- N3. Verify current evidence separately. Never prioritize edits by degree, group or a missing target. Preserve attribution, keyboard navigation and both languages and themes.
- N4. Rebuild and compare partitions, reconcile exclusions, audit representative directed links and item joins, and measure storage and bounded queries. Keep ingestion local and opt-in. Production synchronization remains gated.

## Phase 5 local acceptance

- H1. Open a Turkish article by title or from an existing module. When navigation includes a page ID, stop on a mismatch. Show dated, attributed revision evidence, tag locations, lead and section counts, visible categories, link and file samples. Keep availability and editorial judgment explicit.
- H2. Inspect source-order references, grouped reuse, identical bodies, bibliographic fields and explicit repair markers. Compare candidate sources in one linked article. Never fetch submitted links or infer support from a citation.
- H3. Verify both sides of a Wikidata join before comparing two editions. Preserve distinct project IDs, evidence times and sample limits. Keep publication on Wikipedia.
- H4. Keep map navigation offline. Only an explicit check adds current page-level template observations. Report coverage, moves and revision drift through a text alternative. Preserve the existing budgets, CI layout gate and review requirements.

See the [implemented scope](HEALTH.md). The actionability threshold below remains a public pilot gate. Local prompts invite verification and carry no ranking or prediction.

## Example atlas journey

Search for Ankara, choose the main article, toggle **Giden**, inspect an outgoing title and open the same result in **Liste**. Follow the article, inspect its short extract, open the source in a new tab and use Back to resume the previous graph. A copied link identifies the center. Reopening it may produce different neighbors after edits. A reproducible historical worklist will require a snapshot identifier.

## What comes after the pilot

The initial public API lists cover a single source article or one bounded search. The table describes further coverage and verification work. Priority reflects value hypotheses and dependency cost. The [roadmap](ROADMAP.md) defines promotion criteria.

| Priority | Capability | Required evidence or guardrail |
| --- | --- | --- |
| 1 | Red links, missing pages and orphan discovery | List referring articles, namespace, observation time and counts of distinct sources. Resolve redirects, case variants, moves, disambiguation and creation since capture before suggesting work. Require independent notability and source checks. |
| 1 | Maintenance and citations | Identify recognized local maintenance templates and reference gaps with section or revision evidence. Offer source-search links and DOI/ISBN checks. Mark unknown availability. A matched identifier cannot establish that a source supports a claim. |
| 1 | Reproducible lists | Share a public query with wiki, filters, retrieval window and method version. Support TSV export of public page identifiers, with spreadsheet-safe escaping and attribution. Let editors exclude navigation-template noise. |
| 2 | Change monitoring and patrol | Provide a filtered recent-changes queue with diff links, last confirmed time, gap detection, catch-up and deduplication. Hide suppressed records. Avoid labels implying guilt or contributor risk. |
| 2 | Trend and gap analysis | Compare time ranges of pageviews and revisions, flag unavailable days and show article moves. Compare Wikidata sitelinks across languages, separating ambiguous or unlinked entities from confirmed absence. |
| 2 | Comprehensive atlas | Build reproducible project-wide coverage indices and stream small neighborhoods or aggregates on demand. Support explainable paths and partitions. Expose snapshot dates, unresolved edges and estimated coverage. |
| 3 | Personal workspace | Start with browser-only lists. Gate OAuth, watchlist reads, activity summaries and optional notifications on approved scopes, privacy review, deletion and revocation tests. Keep private watchlist data out of public caches. |
| 3 | Collaboration | Coordinate opt-in WikiProject queues, claims with expiry, notes, conflicts and completion checks. Provide a reporting process and steward ownership before accepting shared content. Link decisions to existing wiki discussion processes. |
| 3 | Responsible assistance | Explain signals, show conflicting evidence, uncertainty and applicability. Allow dismissals and correction reports. Never invent references, rank people by inferred ability or automatically post edits. |

Additional opportunities include **link rescue** after a move, **source reuse discovery** across related articles with manual claim verification and **staleness review** of old high-interest pages. Start with a manually audited list per hypothesis. Suppress sensitive personal inferences and avoid amplifying poorly sourced claims about living people. Do not equate activity or view counts with importance.

## Experience and accessibility

- In the atlas, the graph should own the largest surface. Keep search, filters, legend and camera controls within easy reach. Retain one article inspector and an equivalent list. On phones the inspector becomes a dismissible dialog.
- Keep a stable visual grammar. Blue marks mutual links, teal marks outgoing links and amber marks incoming links. Include text labels and directional icons. Thin peer paths show adjacency. Give the central page visual priority and keep node positions deterministic for a fixed sample.
- Target [WCAG 2.2 AA](https://www.w3.org/TR/WCAG22/). Ensure visible focus, meaningful labels, no dependence on color or dragging alone, reduced motion and keyboard access. Before a public pilot test screen readers, contrast, zoom and 320 px reflow manually. Automated scans alone cannot establish conformance.
- Keep new strings in a typed locale dictionary. Format dates in the user's locale, expose machine timestamps in the API and distinguish source dates from last retrieval. Future right-to-left languages require a layout and bidirectional text review.

## Measurement and boundaries

| Indicator | Target for pilot decision | Collection method |
| --- | --- | --- |
| Can a contributor find and inspect a source? | At least 4 of 5 participants reach an intended source within 90 seconds. | Facilitated sessions with consent and anonymous task totals, outside the app. |
| Is the graph understood? | At least 4 of 5 explain mutual versus incoming and recognize a sample. | Ask for an explanation without prompting. Count misunderstandings. |
| Can editors verify evidence? | No invented edges in audited unchanged pages. Every derived signal has source, method and time. | Manual comparison with independent API queries. Record moves and revision drift separately. |
| Does it fit shared infrastructure? | Bounded requests, cached p95 below 100 ms locally, JS ≤160 kB gzip and CSS ≤20 kB gzip. | Reproducible local checks, then controlled measurements on authorized infrastructure. |
| Are suggestions useful? | Before enabling recommendations, at least 40 of 50 independently checked suggestions per type are actionable, with zero severe safety findings. | Turkish maintainers review examples, report disagreements and false-positive causes. |

These thresholds are proposed gates. No participant research or production telemetry has occurred. Anonymous access and source inspection stay free. No paid dependency, ads, third-party tracking, wiki writing, sanctions, automated moderation, identity linking or social ranking. The local pilot excludes accounts, private data, continuous jobs and external notifications.
