# Changelog

Changes are grouped by user impact. The application version in the source tree is a development identifier. No release has been published.

## Unreleased

### Article research

- [Article health](docs/HEALTH.md) connects discovery, the atlas, VikiRadar and network articles to revision evidence, Turkish template requests and source-order reference inspection. An optional comparison matches English or German sitelinks through Wikidata.
- A separate on-demand map layer checks up to 25 current page IDs. The dated snapshot, tile format and offline navigation remain unchanged.
- Added the pinned wikitext parser. Reinstall Python dependencies when upgrading. The language and filter controls now use native popovers. See [measurements and limitations](docs/VALIDATION.md).

### Changed

- The [snapshot map](docs/VISUALIZATION.md) gives more space to the canvas, uses group-local example titles and provides optional [category evidence](docs/NETWORK.md#optional-map) with group shares and Wikidata links. Directed pairs, paths and original structural assignments are unchanged on the measured generation. Older layouts remain readable.
- A separate [CI job](.github/workflows/ci.yml) installs the offline pins and fails if the builder test is missing or skipped. The [measured build](docs/TOOLFORGE.md#snapshot-gate) exceeds the documented default job memory.

### Added

- An optional [multiscale map](docs/VISUALIZATION.md) for verified local snapshots. Build stable positions offline, explore communities and regions, fly to articles, adjust link layers and follow directed paths. The original anchor index works without the layout packages.

- [Bilgi ağı / Network](docs/NETWORK.md) imports dated Turkish Wikipedia SQL exports locally, serves bounded group, category, neighborhood, low in-degree and directed path queries, and connects to the focused atlas, discovery and VikiRadar. Includes an independent audit, rendering comparison and small offline reconciliation experiment.

- [VikiRadar](docs/RADAR.md) for recent Turkish Wikipedia activity, new articles, repeated changes and selected public logs. Pause and resume, inspect a public revision pair, see sample limits and check the full record on Wikipedia.

- [Contributor discovery](https://github.com/ilkman/vikiatlas/pull/2) with a Turkish home view, six evidence-backed worklists, topic and category filters, revision checks and Wikipedia handoffs.
- Turkish and English project guides, community policies, private reporting instructions, issue forms, PR checklist and monthly dependency proposals.
- CI checks for Git history, local documentation links, repository hygiene, bundled notices and the deployed source link.

### Changed

- Reworked navigation, typography, evidence states, filters and compact layouts across both themes. Kept article positions stable while filtering the focused atlas and added keyboard camera controls. Grouped snapshot aliases by destination within each results page.

- Bound activity reads within the shared provider budget. Coalesce simultaneous inspections, keep revision text out of the server cache and cancel pending reads on shutdown.

- Prioritize lead links in the atlas, expose partial results and redirects, load peer evidence on expansion and reserve API capacity for other operations. See [measurements and limitations](docs/DISCOVERY.md).
- Support links to the exact source revision for hosted builds.

## Foundation

[Merged foundation](https://github.com/ilkman/vikiatlas/pull/1) established Turkish Wikipedia search, a bounded directed atlas with an equivalent text list, local preferences, an attributed İstanbul example and offline regression tests. [Baseline measurements](docs/VALIDATION.md) remain available for comparison.
