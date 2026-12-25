# Toolforge readiness

**Readiness checklist for a future operator.** Hosting requires an authorized tool, approved access and an explicit deployment decision. This repository configures no public deployment. See [development](DEVELOPMENT.md), [privacy](../PRIVACY.md) and [release gates](ROADMAP.md).

## Article inspection gate

The [on-demand reader](HEALTH.md) requires no separate service or layout build. Before hosting, measure worst-case parser CPU, native and Python memory, malformed-input handling, request cancellation and retention with realistic concurrency. Test removal across processes. A thread timeout cannot kill native parsing. Reconsider isolated processing or tighter limits if resource margins are inadequate. A bulk maintenance layer would need a separate approved data source, dated coverage, suppression review and independent storage budget.

## Snapshot gate

Keep the [network](NETWORK.md) local. The [full offline layout](VISUALIZATION.md#resource-measurements) reached 10.52 GiB working set and 11.78 GiB private commit in one Windows process. The final build took 188 s wall and 184 s process CPU. [Toolforge Jobs](https://wikitech.wikimedia.org/wiki/Help:Toolforge/Jobs#Job_quotas) documents defaults of 0.1 CPU and 512 MiB and a quota shared with web services. The observed working set alone was about 21 times the default memory and above even the illustrated 8 GiB shared quota. Retire the earlier 1 GiB trial estimate for layout generation. The example grants no resources. Do not schedule this build under default limits.

A source, building copy with journal and two compressed evidence inputs accounted for 3.66 GiB. Retaining one previous layout raises that subtotal to 5.44 GiB. Budget staging, other downloads, temporary sorts, failed runs, OS and container overhead separately. Private commit is neither RSS nor extra disk to add to that subtotal. A Windows high-water mark cannot establish Linux cgroup memory, import costs, web serving needs or run time under throttling.

Prefer an off-cluster build and separately approved immutable delivery if hosting is considered. Before any trial check actual `toolforge jobs quota`, per-job limits, wall deadlines, mounts, protected storage, rollback capacity and policy. Measure Linux peak memory including file cache, CPU throttling, temporary space, contention and restart behavior on authorized infrastructure. Test the lightweight reader separately before proposing an allocation.

The [Toolforge storage example](https://wikitech.wikimedia.org/wiki/Help:Toolforge/My_first_Ruby_on_Rails_tool) discourages production SQLite on NFS. [ToolsDB](https://wikitech.wikimedia.org/wiki/Help:Toolforge/ToolsDB) suggests alternatives above 25 GB. Local file size does not establish MariaDB index size, throughput or approval. Consider separately approved immutable local copies or a measured indexed subset. Require operator review of [Cloud Services terms §7.2](https://wikitech.wikimedia.org/wiki/Wikitech:Cloud_Services_Terms_of_use), retention, takedown, query logging and contention. No public workload or resource allocation was tested.

## Proposed artifact

One build-service image should compile the Vite frontend from root [package.json](../package.json), install the Python runtime from [requirements.txt](../requirements.txt) and run the [Procfile](../Procfile) web process. Uvicorn listens on port 8000 inside the container, single worker. On a developer machine bind only to loopback as in the [README](../README.md). No persistent disk, shared NFS, job, OAuth secret, wiki credentials or database are needed at this phase.

The [build service guide](https://wikitech.wikimedia.org/wiki/Help:Toolforge/Building_container_images) describes Node-based asset compilation beside a second runtime and [ASGI support](https://wikitech.wikimedia.org/wiki/Help:Toolforge/My_first_Python_ASGI_tool). Do not assume the builder honors all local pins or executes the build script. Inspect the active buildpack versions, root manifest detection, production install of development build tools, port contract and generated files. If the builder lacks Git metadata or automatic asset compilation, prepare and verify an immutable release tree from a clean clone before packaging. Keep local development reproducible and never hand-edit generated files.

## Match the build to its source

Use a fresh checkout of a publicly accessible commit, install locked dependencies and run `npm run build -- --mode hosted` followed by `python -m scripts.check_repository --build`. This compiles the full Git SHA into the source links and checks the bundle and notices. Ordinary local builds link to the repository root. They are unsuitable for hosting. Reject unreviewed files even if ignored by Git. Never publish a temporary PR merge commit as a release.

For browser verification set `VIKIATLAS_EXPECT_REVISION` to the full output of `git rev-parse HEAD` when running `npm run e2e` against a hosted build. Leave it unset for local builds. Verify **Kaynak kodu / Source code** in the footer and help dialog from an unauthenticated browser. The link must resolve to the complete corresponding source, build scripts and exact version of both frontend and server. Retain the public revision for the lifetime of the build, including rollbacks. Operators of modified forks must update the [source repository](../frontend/src/data.ts), the User-Agent and the matching checks to point to their own published source. See [licensing](../frontend/public/THIRD_PARTY.md) and [AGPL §13](../LICENSE).

## Preflight after approval

1. Confirm tool account, role, owner and backup maintainer, deployment authorization and actual CPU, memory, process, storage and request limits. Register a contact and confirm the User-Agent points to a publicly reachable issue tracker. Verify the source link corresponds to the exact served revision. A modified private checkout is not ready to serve.
2. Review [Cloud Services terms](https://wikitech.wikimedia.org/wiki/Wikitech:Cloud_Services_Terms_of_use), the [current deployment guide](https://wikitech.wikimedia.org/wiki/Help:Toolforge/Deploy_your_tool), buildpacks, proxy behavior and source credits. Publish an accurate privacy notice for the deployed configuration. Check incident contact, content removal and abandonment plans. Public traffic must pass through the anonymizing reverse proxy. Inspect infrastructure logging and disable collection of raw search terms, IPs, cookies, identifiers and access tokens in tool-controlled logs.
3. Require a green hosted CI run and known source commit. Rehearse a build in an authorized test tool. Check Python 3.14 and Node 24 availability, native package wheels, npm lock integrity, test-free runtime dependencies and successful frontend compilation. If a runtime changes, retest the revised pins on Linux before adoption.
4. Verify the image contains dist/index.html, hashed assets, the source and font notices and attributed fallback. Confirm the web command, stateless restart and lack of repository credentials in artifacts. Keep the image digest, build log without secrets, resource measurements, prior known-good digest and rollback owner.
5. On explicit launch authorization, use the then-current Components or Jobs web-service procedure. Keep one worker until shared rate and cache coordination is designed. No CI deploy token or automation is configured here.

## Smoke and rollback

- Probe `/api/health`, root, hashed JS, CSS and font files through HTTPS. Confirm CSP, no-referrer, nosniff, API no-store and no direct public origin bypass. Verify the compiled app uses same-origin paths. Ensure the source, privacy, image and license links remain usable.
- Check a known search, a redirect and a small graph once. Repeat to verify the timestamp and cache behavior. Observe memory, CPU, response sizes, errors, 429/503 and tail latency under low traffic. Do not load test public Wikimedia. Run stress and provider failure drills on a local stub.
- For a regression, stop new traffic or roll back to the known-good digest according to current Toolforge procedures. Smoke test again. If data or credits are unsafe, remove affected content entirely until corrected. This release has no persistent application schema to migrate.
- Before adding [ToolsDB](https://wikitech.wikimedia.org/wiki/Help:Toolforge/ToolsDB), test migrations and a restore against a matching local MariaDB. Keep generated credentials in platform-provided secret mechanisms only. Separate [Wiki Replicas](https://wikitech.wikimedia.org/wiki/Help:Wiki_Replicas) reads from application writes. Check actual schema, grants and timeouts. Avoid storing irreplaceable data without verified backups.
- Before any [background job](https://wikitech.wikimedia.org/wiki/Help:Toolforge/Jobs), budget time, memory, disk, API calls and concurrency. Define cancellation, run IDs, watermarks, idempotency, privacy filtering, health, stale-data handling and a replay test. A web restart must not create another ingestion worker.

## Discovery smoke tests

The same build and web command serve the module routes. Fragments stay in the browser. Serve at the origin root with /api on the same origin. Include the existing static notices, font licenses, panorama and attributed İstanbul example. The documentation screenshots are outside the web build.

- Exercise the home feed, a category filter, an orphan check and a red-link source once in an approved test environment. Verify retrieval times, project, revision links, retry and partial results, and that handoff opens Turkish Wikipedia. Recheck the trwiki template aliases and report semantics. Use mocks for contention and provider failures.
- Treat discovery GET terms like article searches in logs. Keep one process with serial HTTP attempts and per-operation reserves. Monitor aggregate 429, 502 and 503 rates, cache misses and response sizes without titles. A provider cooldown affects all modules. Check provider status and any Retry-After before restarting.
- A rollback to the foundation build also removes /api/discover and the new fragments. Replace the web application and static assets together, drain old requests and verify /api/health and the previous atlas. No state migration is needed. Purge any unsafe dated example or screenshots separately. Review suppression before adding durable observations or replica-based worklists.

## Activity checks

After authorization, check one [VikiRadar](RADAR.md) window and one public revision pair. Verify no background requests from an idle process, no proxy caching of API responses, short preview lifetime and no raw identifiers in logs. Test gaps, overlap, pressure and shutdown on mocks. Monitor aggregate lag and clipping. A rollback to the discovery build removes both radar endpoints and the route. Stop the old process and replace its assets together. No checkpoint migration or separate job is required.
