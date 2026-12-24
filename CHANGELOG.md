# Changelog

Changes are grouped by user impact. The application version in the source tree is a development identifier. No release has been published.

## Unreleased

### Added

- [Bilgi ağı / Network](docs/NETWORK.md) imports dated Turkish Wikipedia SQL exports locally, serves bounded group, category, neighborhood, low in-degree and directed path queries, and connects to the focused atlas, discovery and VikiRadar. Includes an independent audit, rendering comparison and small offline reconciliation experiment.

- [VikiRadar](docs/RADAR.md) for recent Turkish Wikipedia activity, new articles, repeated changes and selected public logs. Pause and resume, inspect a public revision pair, see sample limits and check the full record on Wikipedia.

- [Contributor discovery](https://github.com/ilkman/vikiatlas/pull/2) with a Turkish home view, six evidence-backed worklists, topic and category filters, revision checks and Wikipedia handoffs.
- Turkish and English project guides, community policies, private reporting instructions, issue forms, PR checklist and monthly dependency proposals.
- CI checks for Git history, local documentation links, repository hygiene, bundled notices and the deployed source link.

### Changed

- Bound activity reads within the shared provider budget. Coalesce simultaneous inspections, keep revision text out of the server cache and cancel pending reads on shutdown.

- Prioritize lead links in the atlas, expose partial results and redirects, load peer evidence on expansion and reserve API capacity for other operations. See [measurements and limitations](docs/DISCOVERY.md).
- Support links to the exact source revision for hosted builds.

## Foundation

[Merged foundation](https://github.com/ilkman/vikiatlas/pull/1) established Turkish Wikipedia search, a bounded directed atlas with an equivalent text list, local preferences, an attributed İstanbul example and offline regression tests. [Baseline measurements](docs/VALIDATION.md) remain available for comparison.
