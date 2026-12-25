# Architecture and decisions

The local pilot uses one web process with ephemeral provider state and an optional [read-only snapshot](NETWORK.md). See the [development guide](DEVELOPMENT.md) and [privacy notice](../PRIVACY.md). Continuous workers, accounts and general multi-wiki support are proposals.

## Request path

~~~text
Browser
  React state, URL fragment, home and discovery, Graphology, SVG + text list
       | same-origin GET
FastAPI, single Uvicorn process
  /                     Vite dist assets
  /api/search           validate input -> cached prefix search
  /api/discover         validate selection -> cached public evidence
  /api/graph            validate input -> cached neighborhood
  /api/radar            shared, rolling RecentChanges window
  /api/radar/revision   observed change ID -> uncached public revision check
  /api/health           local process only
  /api/article          report, /compare and /survey on explicit selection
  /api/network          bounded local SQLite reads only, optional
       | fixed HTTPS destination, identified HTTPX client
Turkish Wikipedia Action API, plus Wikidata and English or German Wikipedia for comparison
~~~

In development Vite serves the frontend and proxies the API. In the built version FastAPI mounts the static directory after the API routes. Restart after the first build. Root manifests allow buildpack detection. The desktop and mobile layouts use the same domain model.

| Module | Responsibility |
| --- | --- |
| [backend/main.py](../backend/main.py) | ASGI lifetime, HTTP contracts, security headers, static serving and sanitized errors |
| [backend/mediawiki.py](../backend/mediawiki.py) | Shared provider session, concurrency, budgets, retry, memory cache |
| [backend/atlas.py](../backend/atlas.py) | Normalize, resolve, sample, verify and validate response models |
| [radarData](../frontend/src/radarData.ts), [radarModel](../frontend/src/radarModel.ts), [useRadar](../frontend/src/useRadar.ts), [Radar](../frontend/src/Radar.tsx) | Activity contracts, selection and reconciliation, polling lifecycle and review interface |
| [data.ts](../frontend/src/data.ts) and [useArticle.ts](../frontend/src/useArticle.ts) | Browser contracts, graph construction, navigation, cancellation, dated fallback and local preferences |
| [routes](../frontend/src/routes.ts), [Discovery](../frontend/src/Discovery.tsx), [useDiscovery](../frontend/src/useDiscovery.ts) | Typed fragments, home, task selection, evidence rows, cancellable reads and freshness |
| [App](../frontend/src/App.tsx), [Search](../frontend/src/Search.tsx), [Graph](../frontend/src/Graph.tsx), [Details](../frontend/src/Details.tsx) | Workspace, command input, spatial view, accessible list and article inspector |
| [i18n](../frontend/src/i18n.ts), [styles](../frontend/src/styles.css) and [button](../frontend/src/ui/button.tsx) | Typed copy, design variables, control states and theme |

## Contract

The built-in machine-readable schema is at [local OpenAPI](http://127.0.0.1:8000/api/openapi.json). No cross-origin access or wiki write endpoint is provided.

| GET | Request | Success |
| --- | --- | --- |
| `/api/health` | None | `{"status":"ok"}`. No network dependency. Probes must not trigger upstream traffic. |
| `/api/radar` | None | trwiki, UTC start, end and fetched_at, partial and up to 200 events keyed by rcid. See [activity contract](RADAR.md). |
| `/api/radar/revision` | Positive integer rcid from the current sample | Public revision and optional parent, respective timestamps, fetched_at, nullable summary and bounded before/after text. Unavailable or inconsistent records fail closed. |
| `/api/search` | `q` and optional integer `offset` in 0…72, in steps of eight | `hits` of up to eight {id,title} pairs, nullable `next_offset`, `project`, UTC `fetched_at` |
| `/api/discover` | `kind`, optional `scope`, `q` and `offset` | `project`, normalized selection, `source`, `items`, `next_offset`, UTC `fetched_at`, `partial` |
| `/api/graph` | `title` | `center`, `nodes` including center, directed `edges` as [source ID, target ID], center `revision`, shortened plain-text `extract`, `fetched_at`, `project`, `partial`, `lead_ids`, `redirected_from`, `excluded_redirects` |

Normalize underscores, NFC, whitespace and Turkish initial lowercase i and ı. Reject empty, control-bearing, delimiter-bearing and oversized inputs before contacting the provider. Cap title length at 255 UTF-8 bytes. Root responses are scoped to trwiki. Nested comparison reports name their own wiki. IDs are local to the wiki. Timestamps distinguish acquisition from content creation and cache access. Reject inconsistent title-to-ID mappings across verification pages before caching.

Failures use a small `error` code. A 404 denotes a missing or out-of-scope article, 422 invalid input, 429 local budget pressure, 502 bad upstream response, 503 upstream pressure or transient failure and 504 an exhausted request deadline. A busy response carries a retry interval when available. Frontend errors are translated. Raw response bodies, stack traces and user inputs are excluded from error messages.

## Navigation and discovery contract

Fragments keep the static mount usable without a server-side rewrite. The empty fragment and `#/` open home, `#/discover?kind=…` restores filters and offset, and `#/atlas?title=…` opens the explorer. Legacy encoded titles remain valid. Share a query to repeat a selection, with no promise of the same ordering or historical membership. Selection changes abort obsolete fetches. In-place refresh retains visible evidence with a stale warning on failure. The browser checks expiry without polling Wikimedia.

| Kind | Selection and support | Evidence rule |
| --- | --- | --- |
| `citations`, `inline`, `cleanup`, `orphan` | `scope=all` by default, or `topic` / `category` with a required phrase / category name, ≤100 permitted characters. No search operators. | One mainspace search generator with fixed hastemplate, confirmed via filtered templates. Check direct category membership separately in the same query. Orphans additionally need complete, empty direct non-redirect mainspace linkshere data. |
| `uncategorized` | All only | One Uncategorizedpages querypage generator with visible categories. Suppress any visible membership. For both negative checks require batch completion and no outstanding property cursor. |
| `red` | All scope with required referring article `q`, offset zero | Resolve one article, reject disambiguation and source over 512,000 bytes. Parse explicit links for that revision. Recheck up to 12 false exists flags in one current info/links batch without redirect resolution. Require both the source link and explicit namespace-zero missing record. Verify unchanged referring ID and revision. Two to three reads. |

All feeds are bounded to 12 candidates per request. Non-red offsets are multiples of 12 through 72 and the provider must supply the next step. Search and report ordering can change. Partial denotes incomplete property retrieval or a clipped red-link check, independently of next-page availability. A clipped source never proves absence. Excessive input, unsupported combinations, disambiguation as red-link source and oversize sources return 422. Items contain `page: {id,title}`, `revision` and nullable `target`. For red links the page is the referring article and target is an exact title with no invented ID. Source is a canonical template, report or referring title. Time and project apply to every row. The UI provides revision permalinks plus repeatable current queries. Live indexes may differ from revision text.

## Graph semantics and cost

1. Resolve redirects and retrieve page ID, revision, intro extract and up to 24 non-redirect incoming mainspace pages with one query. A redirect requested as center resolves to the destination.
2. Parse section 0 at the resolved revision with links and wikitext. Intersect authored targets in textual order with the parser's existing mainspace links. Skip common nested templates, wiki tables, comments, ref and literal blocks heuristically. The same prefilter serves red links over the full revision. Select the first 17 lead titles and up to seven early inbound titles, then fill duplicates or shortages. Cap at 24 unique titles and 1,100 UTF-8 bytes including center and separators to bound the encoded verification URL.
3. Query the selected titles together with `prop=info|links` and `pltitles` restricted to the same set. Limit to 500 records per page. Follow at most one validated link continuation. Twenty-five pages have at most 625 ordered pairs including self-loops. Preserve only observed directions. If continuation remains, mark partial. Exclude redirects without synthesizing edges to their destinations. Fail closed on conflicting title, page, revision or existence observations across batches. Mark incomplete sets partial. Filter self-links, missing records and pages without a verified direct edge to the center.
4. Sort and deduplicate directed pairs. A maximum of 25 vertices and 600 distinct directed non-self edges reach the browser. Group reciprocal relationships visually with one path. Each edge still counts in the total. The list identifies each center direction and can expand the peer connections relative to its row. Selected direction filters produce an induced subset. Turning peer links off leaves only center edges. Degree-based size and order refer to the unfiltered sample.
5. The client computes degree and adjacency using Graphology, uses stable placement slots for common sizes and an ellipse for smaller graphs. Hover and focus emphasize connected pages. On smaller screens or long titles some labels are abbreviated or hidden. The list retains complete titles. Arrow glyphs and text identify direction. List rows mount verification links and peer buttons on expansion. A local lead filter selects only directly verified neighbors present in the filtered lead. No view or filter requires another graph read.

**Limitations.** Early prose and early inbound links have an advantage. The scanner can miss markup variants or include image captions. Inbound and peer records can include navigation and citation links. Excluding redirect neighbors loses legitimate paths. The old dated example lacks lead metadata and retains its original literal redirects and short-title sampling. Full-page links are used in verification even though the lead supplies candidates. The query sequence is not transactionally consistent. Revision-specific parsing and current link tables may differ during updates. Even `partial=false` describes only verification within the sample. It cannot certify full coverage, missing articles, editorial importance or absence elsewhere.

## Architecture decisions

| ID | Choice | Reason and reconsideration trigger |
| --- | --- | --- |
| A1 | Modular monolith, same origin, one worker | One build, one public origin and bounded provider concurrency. Avoid a distributed cache, CORS or separate static service. Reassess after observing request contention or before horizontal scaling. |
| A2 | Action API first | Live public evidence from local machines without replica credentials. A link query initially returned mostly numeric titles for İstanbul. Lead sampling and batch verification improve breadth with two to four calls before retries. Switch heavy joins to replicas or snapshots after comparing coverage and cost. |
| A3 | Ephemeral state | No durable server records needed. Saved articles and UI choices stay on device. No MariaDB service, migrations or credentials to run the pilot. Add persistence only for durable shared state or precomputed evidence. |
| A4 | Graphology plus SVG | Native SVG labels, focus, keyboard controls and DOM testing at this size. No WebGL requirement. For larger maps see A15. Re-evaluate the compact view beyond 250 nodes or if p95 draw latency exceeds 100 ms. Keep the text view and preserve edge semantics. |
| A5 | Vite SPA, Tailwind, shadcn/ui-style local components, Radix | A stateful exploratory workspace needs little server-rendered content. Locally served assets avoid third-party requests. Keep CSS variables for both themes. Reassess server rendering if public indexable reports become a goal. |
| A6 | No write grants, no outbound recommendation engine | A transparent observation is useful before any edit recommendation. Preserve the active wiki's own permissions, review and history. No planned automated publication. |
| A7 | Home previews one existing feed | Reuse the citation cache and defer the graph. No extra aggregate queries or invented activity. |
| A8 | DiscoveryProvider protocol and ActionDiscovery adapter | One small asynchronous contract in atlas.py. A later replica reader must return equivalent identifiers, provenance, scope, UTC and uncertainty. Audit lag and comparable evidence before switching. |
| A9 | Serial HTTP attempts with shared per-key tasks | Give queued searches a turn between graph calls, keep one in-flight HTTP request, coalesce concurrent misses and reserve part of each window. No per-visitor identifiers. |
| A10 | Keep bounded SVG, load peer proofs on expansion | The [measurements](DISCOVERY.md) stay below the pilot threshold. A second renderer, streamed graph API, persistent database and background workers have no measured need here. |
| A11 | Explicit hosted build mode | Embed the clean checkout’s Git SHA in both source links, verify bundled notices and reject unexpected output. Local development works without Git metadata. The [operator](TOOLFORGE.md) must still confirm public access to the matching source. |
| A12 | Demand-driven overlapping RecentChanges windows | One or two identified reads, 15-second shared cache, bounded replacement and no idle ingestion. Accept sampling and visible gaps. Revisit EventStreams and reconciliation if measured lag or clipping warrants a separate authorized worker. |
| A13 | Inspect one observed revision pair on demand | Check identity, parentage, visibility, sizes and timestamps. For small wikitext pairs, trim shared ends locally. Avoid passing HTML, retaining text or adding parser dependencies. Native comparisons remain authoritative. |

The [research record](RESEARCH.md) contains the official documentation used for compatibility and policy decisions. The pilot measures these choices only on the local setup.

## Safeguards and failure modes

- A lifespan-scoped asynchronous client calls a fixed HTTPS endpoint. It never uses a user-supplied host, wiki token, browser cookies or forwarded IP. Outbound requests identify VikiAtlas and its repository. No visitor-specific limiting keys. The process allows 180 validated application reads and 90 upstream attempts per rolling minute with one active HTTP attempt. Search, graph and discovery each have ten reserved slots in both windows. Radar spends shared capacity only, capped at 45 admissions and 22 attempts. An inspection checks sample membership and can use a second admission. Up to eight distinct loaders may be pending, five per existing operation and three across radar. Duplicates join an existing task. The serial gate covers HTTP attempts and cooldown updates, releasing during backoff. Cookies are cleared before each attempt. Cache hits bypass loader contention.
- Cache up to 256 successful validated responses. Normalize keys by operation, term and search offset. TTL is 90 seconds for suggestions, 300 for discovery and 600 for graphs. Expired entries are removed on subsequent access. A request to refresh may still return the same cached timestamp. Cached search terms can remain in process memory until eviction or exit.
- Each provider operation gets at most three attempts with 1 and 2 second backoff for ordinary transient failures. Honor both Retry-After formats. Apply a shared cooldown of at least five seconds for pressure and maxlag. Long waits return a busy response. Six-second HTTPX timeouts and a 22-second overall loader deadline limit a stall. A canceled browser request can still finish upstream. A single slow attempt, simultaneous pressure on all modules or provider cooldown can still affect all visitors.
- Treat Wikipedia text as untrusted. Render plain text in React with no HTML injection. Use numeric page and revision IDs plus fixed-host, encoded query parameters for title checks. Copied links omit unrelated URL query parameters. Fragments can contain titles and filters. Production headers restrict resources, framing, referrers and caching. Inline styles are permitted for dynamic layout. Frontend dependencies, photo and font are served locally. The source link must point to the served version before release.
- Disable access logs. No telemetry SDKs, tracking pixels, database passwords or environment bundle secrets. Dev-server logs and proxy behavior still require inspection before public use. URL fragments stay in browser history. The search API processes query text in GET URLs. Avoid raw URL logging on any layer. Users can delete bookmarks, clear tab history or remove local site data.
- Display dated archived data only when explicitly available. The file is not merged with fresh results. A status dialog explains the sample and source. If the example becomes unsafe, suppressed or incorrectly attributed, replace or remove it and rebuild.

## Snapshot contract

Decision A14 adds a separate offline index to A3. The web process opens a trusted, operator-selected file with SQLite read-only mode and trusted schema disabled. It starts a transaction per request and never accepts a path or host from a browser. Two simultaneous queries can hold the snapshot semaphore. The synchronous route runs off the event loop with a 100 ms lock timeout and a cooperative 750 ms SQLite progress deadline. These limits cannot interrupt a blocked filesystem or guarantee service under sustained load. VikiRadar still competes with the other live modules for the serial HTTP gate and shared provider cooldown. No network query enters their budget, loader queue or results cache. The application lazily loads the network UI.

GET `/api/network` returns the [typed contract](../backend/atlas.py) from the [indexed reader](../backend/snapshot.py). All responses carry trwiki, nominal dump date, UTC acquisition at initial verified staging, source file hashes, input generation, method, partition checksum, groups, matrix, counts and a permanent partial flag. This flag acknowledges dump skew and exclusions. `next` indicates another bounded window to inspect, possibly empty. Send it as `after` with the same filters and `version`. IDs, including category target IDs, are positive integers through 20 million. Zero selects the remainder group. Default page size 24, maximum 48.

| View | Input and bound | Semantics |
| --- | --- | --- |
| overview | Default, ≤13 groups | Rows of the ordered matrix are sources. Counts include the diagonal. |
| group / sparse | Anchor page ID or 0, after page ID | Indexed members. Sparse scans up to 1,024 plus a lookahead and returns members with at most one incoming edge. |
| category | Category linktarget ID, after page ID | Observed direct category memberships. Hidden and maintenance categories can appear. A linktarget ID can change between generations. |
| search | Normalized prefix q, offset through 240 | Turkish-aware folded prefix range over titles and resolved aliases. The matched spelling can differ from the destination. |
| article | ID, direction all / incoming / outgoing / mutual, after neighbor ID | Merge ordered forward and reverse scans to their common complete boundary. Read at most 257 per side when filtering. Return disjoint direction classes, two possible redirect witnesses, degrees, unmatched target count and up to 12 categories. |
| path | ID and target | Directed bidirectional breadth-first search, expanding a smaller frontier by complete layers. First intersection gives a shortest path. Stop at 5 layers, 512 expansions or 12,000 traversed links. Only exhaustion proves disconnection within this index. |

Version conflicts return 409. Invalid requests return 422, unavailable pages 404, local contention 429 and missing configuration or unreadable generations 503. All API responses use no-store. Never place a database in a static mount. See [recovery and local reconciliation](NETWORK.md#import-and-recovery).

### A15 · Optional spatial index

The [offline builder](../scripts/layout_atlas.py) extends a **copy** of A14 with article positions, tile membership and bounded structural summaries. Overview, article and path responses can include a layout with up to 49 selected positions. Older indexes retain A14. The source version identifies the import. The layout digest separately identifies the ordered placement rows. Membership numbers and positions only apply to that generation.

A16 keeps both structural partitions and changes the offline ranking and sampling in layout method 2. `centers` contains mean x and y by displayed group for camera targeting, independent of the example page’s coordinates. At most 64 group landmarks can carry [evidence](../scripts/map_evidence.py). Absent means unavailable. An empty list means no eligible category passed. Each of at most three rows includes the category linktarget `id`, original `title`, direct membership count in this community (`members`), count across the snapshot (`total`) and nullable Wikidata category `item`. Use the group size as the share denominator. The category route opens the full snapshot category. Summaries and centers are outside the placement digest. Keep the snapshot version and layout method with comparisons. Method 1 still uses global incoming degree and has no summaries. Neither method assigns a topic.

GET `/api/network/tiles` requires `version`, `digest` and integer `z`, `x`, `y`. Levels run from 0 to 6. Coordinates start at zero and must be smaller than 2 to the power z. Read up to two adjacent tiles per axis, clipped at the border. Return at most 3,600 overview points or 4,800 detail points with page IDs, titles, positions, structural IDs, counts and example destination IDs. Join responses to the matching overview for provenance. A14 concurrency, deadlines and cache policy apply. Mismatched generations return 409.

The browser requests one viewport window at a time, cancels obsolete reads and paints bounded Canvas layers. Keep Graphology and SVG for small navigable graphs and HTML lists for text access. See [design, tradeoffs and measurements](VISUALIZATION.md).

## A17 · Bounded article evidence

The [article workspace](HEALTH.md) uses three same-origin GET routes. The local process probe stays separate. [Domain contracts](../backend/atlas.py) own joins and public-field selection. [Parser helpers](../backend/references.py) have no transport. The [browser contract](../frontend/src/healthData.ts) checks reports, pairs and map joins. [Request state](../frontend/src/useEvidence.ts) separates keys and cancels obsolete reads.

| Route | Selection and reads before retries | Evidence |
| --- | --- | --- |
| `/api/article` | One title, one query for the current public revision, main slot and indexes | Resolve identity, check revision ID, SHA-1 visibility, wikitext type and size. Return derived fields only. Independently clip links, images and non-hidden categories at 24, exposing cursors as clipped field names. |
| `/api/article/compare` | One QID and enwiki or dewiki. Up to three requests for sitelinks, the selected page and P18. | Check item and selected edition. The browser also matches the originating title and QID. The sitelink revision does not identify the later P18 sample. Unavailable properties remain nullable. |
| `/api/article/survey` | Repeated ids, 1–25 distinct values in 1…20 million, one batch | Request visible revision metadata and a fixed template list. Exclude assessments from the overlay. Show current observation time and partial coverage independently of the snapshot. |

These operations share a single article allowance of 45 admissions, 22 upstream attempts per minute and three pending loaders within A9. No change to global limits, reserved slots, serialization, coalescing, retries or the 22-second deadline. Use fixed HTTPS destinations and reject HTTP redirects. Request identity encoding and cap article-operation responses at 1 MiB. Cache validated public observations for 60 seconds. The browser hides them after about two minutes. Suppression after retrieval remains possible. See [removal handling](../PRIVACY.md).

Reject sources above 512,000 bytes, more than 60,000 scanned delimiters or depth above 80 in the conservative preflight. Parsing runs off the event loop. The complexity guard cannot enforce a hard CPU limit. The pinned MIT parser has no runtime dependencies. Native browser popovers for the two menus keep the combined assets within budget. Recheck browser support and screen readers before release. No persistent index, worker, AI model or arbitrary URL relay is needed. See [infrastructure gates](TOOLFORGE.md).

## Proposed evolution

**Data contracts.** Add a server-side project registry for allowed wiki ID, API host, namespace and normalization rules. Use (project, page_id) as identity, revision and canonical title as observations. Pass interface locale separately. Include source kind, method version, window, observed time, freshness state and continuation in future derived results. Maintain a local adapter and deterministic offline tests for every provider.

**MariaDB.** Start with versioned SQL migrations using utf8mb4 and explicit normalized title comparison. Validate against a local MariaDB matching the then-current ToolsDB version. Keep application tables separate from read-only Wiki Replicas. Candidate schema, subject to quota and privacy review:

| Relation | Key and purpose | Lifecycle |
| --- | --- | --- |
| project | wiki ID and allowed metadata | Maintainer controlled |
| observation | wiki ID, page ID, revision, observation time, method | Replace superseded public observations and recheck suppression |
| gap_candidate | wiki ID, normalized target, run ID and referring-page evidence | Revalidate before display, prune on creation or expiry |
| run | job key, run ID, source watermark, attempt and status | Unique publication per watermark, retain last known good run |
| checkpoint | job and partition with last durable offset | Update only after idempotent writes commit |

Store bounded derived sets, not a full historical graph in ToolsDB. Estimate bytes per row including indexes on a real sample before extrapolating. Use indexed keyset scans, bounded connection pools, query deadlines and EXPLAIN checks. For a full graph, partition snapshots and serve neighborhoods on demand using separately approved storage. Reject workloads that exceed the granted budget. Maintain offsite backups of irreplaceable state with restore drills. Any new private data needs its own retention, access and deletion design first.

**Workers.** Run scheduled reconciliation and continuous ingestion as separate Toolforge Jobs from a common image. Claim leases, checkpoint progress, reject overlapping writers and publish a new run atomically. Use event ID deduplication and bounded reconnect backoff. On gaps fall back to recentchanges reconciliation. On overload pause jobs before interactive traffic. Expose data lag and job health, never silent stale success.

**Identity and operations.** Gate OAuth on consumer review, minimum read scopes, short-lived tokens, verified callbacks, state and PKCE where supported, server-side token protection and secure session cookies. Require logout, revocation, deletion and isolation tests. No third-party analytics. Measure aggregate errors by route and status, dependency latency, cache effectiveness, job lag and memory without retaining raw titles, cookies, actor IDs or IPs. Evaluate backpressure before adding workers or replicas.
