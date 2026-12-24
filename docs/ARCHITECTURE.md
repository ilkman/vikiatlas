# Architecture and decisions

Status as of the local pilot. Decisions in the first five sections describe this checkout. Persistence, ingestion workers, identity and multi-wiki support are design proposals.

## Request path

~~~text
Browser
  React state, URL fragment, Graphology, SVG + text list
       | same-origin GET
FastAPI, single Uvicorn process
  /                     Vite dist assets
  /api/search           validate input -> cached prefix search
  /api/graph            validate input -> cached neighborhood
  /api/health           local process only
       | fixed HTTPS destination, identified HTTPX client
Turkish Wikipedia Action API
~~~

In development Vite serves the frontend and proxies the API. In the built version FastAPI mounts the static directory after the API routes. Restart after the first build. Root manifests allow buildpack detection. The desktop and mobile layouts use the same domain model.

| Module | Responsibility |
| --- | --- |
| [backend/main.py](../backend/main.py) | ASGI lifetime, HTTP contracts, security headers, static serving and sanitized errors |
| [backend/mediawiki.py](../backend/mediawiki.py) | Shared provider session, concurrency, budgets, retry, memory cache |
| [backend/atlas.py](../backend/atlas.py) | Normalize, resolve, sample, verify and validate response models |
| [data.ts](../frontend/src/data.ts) and [useArticle.ts](../frontend/src/useArticle.ts) | Browser contracts, graph construction, navigation, cancellation, dated fallback and local preferences |
| [App](../frontend/src/App.tsx), [Search](../frontend/src/Search.tsx), [Graph](../frontend/src/Graph.tsx), [Details](../frontend/src/Details.tsx) | Workspace, command input, spatial view, accessible list and article inspector |
| [i18n](../frontend/src/i18n.ts), [styles](../frontend/src/styles.css) and [button](../frontend/src/ui/button.tsx) | Typed copy, design variables, control states and theme |

## Contract

The built-in machine-readable schema is at [local OpenAPI](http://127.0.0.1:8000/api/openapi.json). No cross-origin access or wiki write endpoint is provided.

| GET | Request | Success |
| --- | --- | --- |
| `/api/health` | None | `{"status":"ok"}`. No network dependency. Probes must not trigger upstream traffic. |
| `/api/search` | `q` and optional integer `offset` in 0…72, in steps of eight | `hits` of up to eight {id,title} pairs, nullable `next_offset`, `project`, UTC `fetched_at` |
| `/api/graph` | `title` | `center`, `nodes` including center, directed `edges` as [source ID, target ID], center `revision`, shortened plain-text `extract`, `fetched_at`, `project`, `partial` |

Normalize underscores, NFC, whitespace and Turkish initial lowercase i and ı. Reject empty, control-bearing, delimiter-bearing and oversized inputs before contacting the provider. Cap title length at 255 UTF-8 bytes. All responses are scoped to trwiki. IDs are local to the wiki. Timestamps record successful acquisition, not content creation or cache access. Reject inconsistent title-to-ID mappings across verification pages before caching.

Failures use a small `error` code. A 404 denotes a missing or out-of-scope article, 422 invalid input, 429 local budget pressure, 502 bad upstream response, 503 upstream pressure or transient failure and 504 an exhausted request deadline. A busy response carries a retry interval when available. Frontend errors are translated. Raw response bodies, stack traces and user inputs are excluded from error messages.

## Graph semantics and cost

1. Resolve redirects and retrieve page ID, revision, intro extract and up to 24 non-redirect incoming mainspace pages with one query. A redirect requested as center resolves to the destination.
2. Parse section 0 of that revision for existing outgoing mainspace titles. Favor alphabetic initial characters and ≤19 characters. Evenly space the selection across this subset. Reserve up to seven candidate slots for incoming pages in API order. Fill duplicates or shortages from remaining candidates. Cap at 24 unique titles and 1,100 UTF-8 bytes including center and separators to bound the encoded verification URL.
3. Query the selected titles together with `prop=links` and `pltitles` restricted to the same set. Limit to 500 records per page. Follow at most one validated link continuation. Twenty-five pages have at most 625 ordered pairs including self-loops. Preserve only observed directions. If continuation remains, mark partial. Filter self-links, missing records and pages without a verified direct edge to the center.
4. Sort and deduplicate directed pairs. A maximum of 25 vertices and 600 distinct directed non-self edges reach the browser. Group reciprocal relationships visually with one path. Each edge still counts in the total. The list identifies each center direction and can expand the peer connections relative to its row. Selected direction filters produce an induced subset. Turning peer links off leaves only center edges. Degree-based size and order refer to the unfiltered sample.
5. The client computes degree and adjacency using Graphology, uses stable placement slots for common sizes and an ellipse for smaller graphs. Hover and focus emphasize connected pages. On smaller screens or long titles some labels are abbreviated or hidden. The list retains complete titles. View changes and filtering do not make network calls.

**Limitations.** Reading the lead plus incoming candidates skews toward short titles and early inbound results. Navigational templates, reference templates and redirect targets may dominate. A redirect neighbor is the literal link target. Opening it can change the center title. Full-page links are used in verification even though the lead supplies candidates. The query sequence is not transactionally consistent. Revision-specific parsing and current link tables may differ during updates. Even `partial=false` describes only verification within the sample. It cannot certify full coverage, missing articles, editorial importance or absence elsewhere.

## Architecture decisions

| ID | Choice | Reason and reconsideration trigger |
| --- | --- | --- |
| A1 | Modular monolith, same origin, one worker | One build, one public origin and bounded provider concurrency. Avoid a distributed cache, CORS or separate static service. Reassess after observing request contention or before horizontal scaling. |
| A2 | Action API first | Live public evidence from local machines without replica credentials. A link query initially returned mostly numeric titles for İstanbul. Lead sampling and batch verification improve breadth with two to four calls before retries. Switch heavy joins to replicas or snapshots after comparing coverage and cost. |
| A3 | Ephemeral state | No durable server records needed. Saved articles and UI choices stay on device. No MariaDB service, migrations or credentials to run the pilot. Add persistence only for durable shared state or precomputed evidence. |
| A4 | Graphology plus SVG | Native SVG labels, focus, keyboard controls and DOM testing at this size. No WebGL requirement. Sigma.js remains the preferred large-network renderer. Evaluate on real neighborhoods beyond 250 nodes or if p95 draw latency exceeds 100 ms. Keep the text view and preserve edge semantics. |
| A5 | Vite SPA, Tailwind, shadcn/ui-style local components, Radix | A stateful exploratory workspace needs little server-rendered content. Locally served assets avoid third-party requests. Keep CSS variables for both themes. Reassess server rendering if public indexable reports become a goal. |
| A6 | No write grants, no outbound recommendation engine | A transparent observation is useful before any edit recommendation. Preserve the active wiki's own permissions, review and history. No planned automated publication. |

The [research record](RESEARCH.md) contains the official documentation used for compatibility and policy decisions. The pilot measures these choices only on the local setup.

## Safeguards and failure modes

- A lifespan-scoped asynchronous client calls a fixed HTTPS endpoint. It never uses a user-supplied host, wiki token, browser cookies or forwarded IP. Outbound requests identify VikiAtlas and its repository. No visitor-specific limiting keys. The process allows 180 validated application reads and 90 upstream attempts per rolling minute with one loader and at most eight pending loaders. Cache hits bypass loader contention.
- Cache up to 256 successful validated responses. Normalize keys by operation, term and search offset. TTL is 90 seconds for suggestions and 600 for graphs. Expired entries are removed on subsequent access. Coalesce identical requests by rechecking under a lock. A request to refresh may still return the same cached timestamp. Cached search terms can remain in process memory until eviction or exit.
- Each provider operation gets at most three attempts with 1 and 2 second backoff for ordinary transient failures. Honor both Retry-After formats. Apply a shared cooldown of at least five seconds for pressure and maxlag. Long waits return a busy response. Six-second HTTPX timeouts and a 22-second overall loader deadline limit a stall. A canceled browser request can still finish upstream. Serial execution risks head-of-line blocking and the global limit can affect all visitors.
- Treat Wikipedia text as untrusted. Render plain text in React with no HTML injection. Numeric page and revision IDs form wiki URLs. Copied links omit query parameters. Production headers restrict resources, framing, referrers and caching. Inline styles are permitted for dynamic layout. Frontend dependencies, photo and font are served locally. The source link must point to the served version before release.
- Disable access logs. No telemetry SDKs, tracking pixels, database passwords or environment bundle secrets. Dev-server logs and proxy behavior still require inspection before public use. URL fragments stay in browser history. The search API processes query text in GET URLs. Avoid raw URL logging on any layer. Users can delete bookmarks, clear tab history or remove local site data.
- Display dated archived data only when explicitly available. The file is not merged with fresh results. A status dialog explains the sample and source. If the example becomes unsafe, suppressed or incorrectly attributed, replace or remove it and rebuild.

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
