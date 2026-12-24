# Delivery roadmap

Progress is gated by evidence and available permissions. Thresholds for future milestones are proposed product decisions. Review them with the Turkish community. The local foundation and [Phase 2 discovery](DISCOVERY.md) are implemented. The [hosting checklist](TOOLFORGE.md) and [acceptance criteria](PRD.md) gate a public pilot independently. Phase numbers identify workstreams. Local discovery can be tested before hosting.

| Phase and owner role | Deliverable | Exit evidence |
| --- | --- | --- |
| 0 · Foundation / maintainers | Local article search, bounded graph, list, provenance, source handoff, preferences, tests and docs | Fresh install passes Python and JS checks, graph ≤25 nodes, ≤600 directed edges, ≤4 reads before retries. Live search and recenter work. Cached local p95 <100 ms over 30 reads. No critical review issue open. Hosted CI result tracked separately. |
| 1 · Public pilot / operator and Turkish reviewers | Approved Toolforge test instance, privacy and source notices, feedback process, accessibility and sampling audit | Membership and tool permissions confirmed. Hosted CI green. Restore prior build in a drill. Probe 20 diverse titles including redirects, stubs, biographies and non-ASCII. Verify 100 stable sampled edges against source link records with zero inventions. Compare response sizes and latencies. Achieve the PRD task targets and resolve blocking accessibility defects. |
| 2a · Local discovery / maintainers | Turkish dashboard, six worklists, category and phrase filters, dated evidence and bounded explorer | [D1–D7](PRD.md) functional checks, local samples and independent review recorded in [validation](VALIDATION.md). No credentials or persistent jobs required. |
| 2b · Coverage / data maintainer | Reproducible cross-article queues, title variants, source leads, project filters and export | Inspect replica views and quotas after approval. Require migration and rollback tests if storage is justified. Each item includes source and age. Revalidate 100 red-link candidates and classify ≥95 correctly including redirects and title variants. At least 40/50 actionable per suggested task type. No unpublished content or auto-edits. |
| 3 · Activity / operations and patrollers | Recent-change stream, diff handoff, incident recovery and optional public topic feeds | Replay 10,000 recorded or explicitly synthetic test events with 10% duplicates, forced disconnects and out-of-order delivery. No duplicate published event IDs. Expose every injected gap. Reconcile or mark unknown. During an authorized observation window p95 event-to-display lag ≤90 seconds when healthy. |
| 4 · Atlas and history / data and visualization maintainers | Versioned coverage baseline, neighbor and path queries, Wikidata gap comparisons, traffic windows, Sigma evaluation | Document storage forecast and quota approval. Rebuild a partition twice with matching checksums. Reconcile counts to the named snapshot with exclusions explained. Audit 100 entity mappings with ≤5 incorrect joins. Compare SVG and WebGL at 25, 250 and 1,000 nodes, including a non-WebGL route and list parity. |
| 5 · Private workspace / security and privacy reviewers | Optional OAuth, private lists, self-analytics, watchlist reads and opt-in notifications | Approved consumer and retention plan. Tests for session fixation, callback state, cross-account isolation, revocation, deletion and unsubscribing. Zero private entries in shared caches or logs. Anonymous discovery continues through identity outages. |
| 6 · Collaboration / project stewards | WikiProject queues, assignments with expiry, notes, handoffs, moderation and another approved wiki | Run a consented group pilot. Concurrent claims yield one owner, expiration releases work, reports reach an identified steward and no hidden data appears in export. Repeat the provider contract suite on a second project without Turkish-specific hardcoding. |

### Phase 3 status

The [local activity workspace](RADAR.md) uses overlapping reads on demand. The [synthetic replay and local tests](VALIDATION.md) cover deduplication and recovery. The hosted p95 event-to-display gate remains open. Measure acquisition to first available notification separately from the reader’s decision to accept rows. Include clipped windows and outages in the report. Require authorized observation, documented removals and sustainable quotas before considering a continuous worker. Topic feeds and durable replay remain proposals.

### Phase 4 status

The [local snapshot network](NETWORK.md) supports a full dated trwiki import, bounded exploration, directed paths and local reconciliation experiments. [Validation](VALIDATION.md#phase-4--snapshot-network) covers matched partition checksums, exclusions, a 100-item sitelink audit and SVG versus WebGL primitives. Keep the milestone open for approved storage, multilingual gap comparisons, traffic windows, production reconciliation, real-device testing and contributor research. No hosting or continuous update claim follows from a local import.

## Next decisions

1. Extend the initial three-title check to the 20-title panel. Independently audit inbound and peer edges, template leakage, alias losses and precision of red-link repair suggestions. Include direct markup, redirects, short leads and malformed wikitext.
2. Have Turkish contributors review language, legibility, support for assistive technology and likely first task types. Request explicit permission before outreach. Define report handling before collecting feedback.
3. After access approval, inspect quotas, the current builder and replica lag. Choose the smallest public pilot. A backlog queue can precede a full graph if contributors find it more useful.
4. For each phase, document data lineage, version, tests, privacy impact, cost ceiling, fallback and removal procedure before enabling it. Keep unsafe or unaffordable features disabled. A successful demonstration alone cannot authorize production.

## Stop and rollback conditions

Exposure of credentials, private or suppressed data, unexplained edges or an accidental wiki write blocks release immediately. Stop the affected path, follow the [security policy](../SECURITY.md) and verify removal before restoration. For provider pressure, failed reconciliation, storage exhaustion or excessive lag, pause ingestion and show the last labeled safe result or an unavailable state. Revert to the previously verified image and data generation. Maintain read-only source handoff whenever safe.
