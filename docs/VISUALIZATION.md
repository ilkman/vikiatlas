# A multiscale map of Turkish Wikipedia

[Build the map](NETWORK.md#optional-map) · [Data audit](VALIDATION.md#phase-4--snapshot-network) · [API](ARCHITECTURE.md#snapshot-contract) · [Credits](../frontend/public/THIRD_PARTY.md)

![English dark theme showing community landmarks, example articles and a sample of 3,600 points](screenshots/network-map.png)

Local snapshot of the 1 December 2026 trwiki export. Titles and links by [Turkish Wikipedia contributors](https://tr.wikipedia.org/), acquired 24 December 2026 at 21:17:41 UTC. VikiAtlas selected the examples and computed positions. Follow page histories for attribution and preserve the [content notices](../frontend/public/THIRD_PARTY.md) including [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

## Reading the map

The previous overview put 12 anchors and a remainder on a ring. Opening an article replaced that geometry with another ring. The compact view remains useful for comparing directions. To carry context across searches the map assigns one position to each article for a particular layout generation.

1. Begin with the largest communities. An example title identifies a real page in each group. Templates can make a utility page such as *Otorite kontrolü* prominent. Numbers identify groups, colors repeat and geometry is schematic. Proximity does not establish a link.
2. Zoom past 2.4× for regional examples and to 6× for individual titles. The camera ranges from 1× to 128×. At each scale labels compete for screen space. A missing label carries no evidence of absence.
3. Search for İstanbul and choose a suggestion. The camera moves to the stored position at 14×. Selected neighbors and path steps come from separate indexed reads. Some destinations are far away. Fit the current selection or inspect the full titles and redirect evidence in the list. The inspector connects to categories, Wikidata where available and independent contributor workflows.
4. Compare incoming, outgoing and cross-community outgoing counts. High external degree can suggest a page to inspect for connections. It is sensitive to degree, templates and the choice of partition. It does not measure betweenness, editorial importance, reliability, quality or readership. A sparse background filter only applies to sampled points.

[Open Knowledge Maps](https://openknowledgemaps.org/) illustrates the value of moving from an overview to example records. [Mapbox label placement](https://docs.mapbox.com/help/dive-deeper/optimize-map-label-placement/) motivated priority and multiple candidate offsets. [Tableau highlight actions](https://help.tableau.com/current/pro/desktop/en-us/actions_highlight.htm) illustrate how dimming context can preserve orientation. Here the canvas reserves control space and prioritizes selection. Paths also have an ordered HTML sequence. Lists expose landmarks and visible pages, with a separate full-index prefix search.

## Offline graph experiments

All graph measurements below use the [audited import](VALIDATION.md#phase-4--snapshot-network), generation `c9979238a48569631994ef24823d45cf65b7eec14f0bd54d46bfdf9d43e32067`. These local measurements inform engineering choices. They are neither hosting estimates nor evidence of semantic accuracy.

**Partition trial.** Draw 71,189 distinct ordinal positions from 711,893 page IDs in ascending order with NumPy default_rng(42).choice without replacement. Keep induced links in source and destination order and all sampled vertices. The undirected projection retained 553,152 links and had 7,621 connected components. Each directed pair contributes one unit, so reciprocal pairs contribute twice. Using igraph 1.0.0, seed 42 and modularity at resolution 1 gave the following exploratory results.

| Algorithm | Partition time | Modularity | Groups | Articles in groups of at least two |
| --- | ---: | ---: | ---: | ---: |
| Louvain | 1.831 s | 0.893280 | 7,756 | 64,102 |
| Leiden, two runs | 0.431 / 0.392 s | 0.896932 | 7,813 | 64,102 |

The induced graph loses many links. Its fragmentation cannot predict full-graph coverage. The [Leiden paper](https://arxiv.org/abs/1810.08473) discusses connectivity problems in Louvain. Leiden was faster in this trial. We ran it twice at different resolutions on the full projection. Intersecting assignments yields nested regions but gives no connectivity guarantee for each intersection.

**Layout trial.** On the first 3,500 sampled vertices and 1,507 induced links, 100 iterations of igraph Fruchterman–Reingold took 0.037 s and default DrL took 2.112 s. Graphology 0.26.0 with graphology-layout-forceatlas2 0.10.1 and Barnes–Hut took 1.189 s for 100 iterations and 4.175 s at 10,000 vertices and 10,602 links. These small, sparse trials compare costs, with no common convergence or quality criterion. [ForceAtlas2](https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0098679) supports continuous exploration. For deterministic navigation we instead precompute a coarse-to-fine packing and never relax it when the viewport changes.

## Full snapshot results

The [builder](../scripts/layout_atlas.py) uses sorted IDs, ordered edges, seed 42 and two Leiden iterations per partition. The original directed index remains authoritative for all counts, paths and redirect evidence.

| Measure | Observed |
| --- | ---: |
| Indexed articles / directed pairs | 711,893 / 57,146,137 |
| Original named anchor membership / remainder | 202,296 (28.42%) / 509,597 |
| Communities at resolution 1 / singleton communities | 332 / 143 |
| Articles in multi-article communities | 711,750 (99.98%) |
| Two largest communities | 201,005 / 133,366 |
| Groups at resolution 12 / nested intersections | 687 / 3,090 |
| Distinct positions / total assigned | 711,893 / 711,893 |
| Cross-community directed pairs | 4,888,872 |
| Local example links / via resolved redirects | 708,781 / 21,704 |
| Original / extended file size in bytes | 1,874,993,152 / 1,918,259,200 |

Named anchor coverage and structural membership answer different questions. No topic labels were inferred. Reported modularity was 0.869913 at resolution 1 and 0.734904 at resolution 12. The objectives differ across resolutions. Category memberships and Wikidata IDs remain separate source evidence. A category can be hidden or used for maintenance, and an item ID alone says little about a group.

- Rank communities and regions by population. Pack the largest 160 communities and a combined small-group area. Pack up to 80 areas inside each, sharing space for the tail while retaining distinct IDs. Distribute articles around regional centers with seeded angular offsets and smooth shears. Round to integer positions on a 1,500,000 × 1,000,000 plane. Overlaps in projection remain possible.
- Use the highest incoming degree, then lowest page ID for examples. Keep landmarks for the largest 64 communities and 256 regions and the 96 largest ordered flows between those communities. For each page with a local outgoing link, retain one example destination by the same rank. Draw a subset of arcs and links. Verify a specific pair in the directed article view.
- Two local runs took 131.96 and 145.73 s **after** the file copy, including index construction and SQLite quick check. Reading took 24.59 and 25.18 s. Partitioning finished at 120.09 and 134.02 s, geometry and link statistics at 122.44 and 136.35 s. Peak builder memory was not measured.
- Both runs yielded SHA-256 `e052bf24151b5a5cf76357a264c2205d9f89a67aed3478f6474fe8e101d794c0` over rows ordered by page ID. Fields are page ID, x, y, zero-based community and region, external degree and local destination ID or zero, each little-endian signed 64-bit. This tests same-environment repeatability. New inputs, package versions or platforms may move articles.

### Spatial sampling

Store a ranked prefix per tile at seven levels. A seeded draw gives 0.15% probability of priority before sorting the rest by descending incoming degree and ascending ID. This is a hub-biased sample. At level zero the 3,600 points cover 88 communities and 464 regions. At higher levels each tile contributes up to 1,200 points. A viewport query reads at most four tiles. The browser clips to the view and adds the selection separately.

| Level | 0 | 1 | 2 | 3 | 4 | 5 | 6 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Points across all tiles | 3,600 | 4,800 | 19,200 | 57,996 | 169,326 | 380,510 | 663,194 |

Zoom can change the sample. Across all levels 663,194 distinct articles appear as background points. The other **48,699** have positions and can still be located through title search and article navigation. No background layer represents a census. The prefix search itself has a pagination bound, so refine a broad prefix.

## Rendering choices

[Draw layers](../frontend/src/drawWorld.ts) consume the camera, selected relationships, landmarks and sampled points. [Projection and validation](../frontend/src/landscape.ts) are independent of [interaction state](../frontend/src/World.tsx). Requests are versioned, debounced and aborted when obsolete. The camera interpolates over 420 ms unless reduced motion is requested. Controls and text remain HTML. Keep the compact SVG, Graphology model and lists available independently. Bounded drawing and offline positioning avoided a worker or new browser dependency. Revisit workers or GPU rendering if dense labeled scenes exceed the interaction budget.

**Real subgraphs, experimental harness.** [Sigma](https://www.sigmajs.org/concepts/rendering/) provides a WebGL renderer. In a 1,300 × 780 headless Edge surface with the two ForceAtlas2 outputs above, Sigma 3.0.2 with Graphology import and labels disabled took 69.1 / 42.0 ms to initialize. A simple Canvas points-and-lines pass took 4.6 / 14.5 ms. Across 20 alternating pans, p95 through two animation frames was 8.4–8.5 ms for both. The Canvas pass omitted features such as picking. Different setup costs and warm-up make this directional evidence only.

**Synthetic primitives.** Run `node scripts/benchmark_render.mjs` after [browser setup](DEVELOPMENT.md). One local run in headless Edge, three line segments per point, no titles, picking or API. Cells give initial draw / p95 of 20 alternating pans through two animation frames in milliseconds. The first SVG measurement includes cold startup. Scheduling and GPU behavior vary.

| Points | SVG 1366 | Canvas 1366 | WebGL 1366 | SVG 390 | Canvas 390 | WebGL 390 |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 25 | 75.8 / 8.4 | 4.5 / 8.4 | 9.6 / 8.4 | 4.2 / 8.4 | 5.1 / 8.4 | 6.2 / 8.4 |
| 250 | 4.7 / 8.5 | 3.0 / 8.5 | 5.7 / 8.6 | 8.2 / 8.5 | 2.9 / 8.6 | 4.4 / 8.5 |
| 1,000 | 14.7 / 8.5 | 1.4 / 8.4 | 4.3 / 8.8 | 15.2 / 8.4 | 1.0 / 8.4 | 4.6 / 8.4 |
| 10,000 | 155.7 / 45.9 | 5.5 / 8.5 | 5.0 / 8.5 | 162.2 / 42.3 | 9.0 / 8.4 | 5.5 / 8.5 |
| 25,000 | 420 / 133.4 | 19.2 / 9.0 | 6.0 / 8.5 | 381.4 / 111.2 | 13.5 / 12.0 | 12.3 / 12.2 |

### Real application measurements

Run `node scripts/benchmark_map.mjs 8000` against each local production build with the corresponding snapshot. These are medians across five fresh headless Edge contexts per size, reduced motion, loopback and provider calls blocked. Compare main at `ef7393d` with the extended map. Readiness is navigation through overview mount and two frames, including the first tile for the map. The original phone starts with a list. For panning it switches to SVG. Pan measures 30 alternating synthetic arrow events through two frames per run. Heap is Chromium's approximate used JS heap. Transfer sums resource entries excluding the HTML document, without server compression.

| View | Ready ms | Fetches | Transfer bytes | JS heap bytes | Pan p95 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Original 1440 × 940 | 416.6 | 1 | 687,805 | 5,455,085 | 8.5 |
| Map 1440 × 940 | 472.9 | 2 | 971,929 | 6,803,101 | 8.7 |
| Original 390 × 844 | 409.3 | 1 | 687,805 | 5,364,163 | 8.5 |
| Map 390 × 844 | 470.6 | 2 | 971,929 | 8,080,911 | 8.5 |

The map adds 284,124 transferred bytes and 56–61 ms locally. With Node gzipSync on the local bundles, total JavaScript grew from 153,539 to 153,771 bytes and CSS from 11,347 to 13,400 bytes. Removing the class-merging dependency offset most of the new lazy JavaScript. A separate animated İstanbul search trial over 850 ms had 4.3 ms p95 frame intervals on both sizes and maxima of 83.4 and 25.1 ms respectively. The desktop outlier warrants profiling on physical devices. Frame intervals omit input processing before the first frame and do not establish device frame rates.

The two languages, themes, narrow viewports down to 320 CSS pixels, keyboard navigation, reduced motion and failure paths received local checks. Axe found no violations in 17 final screen samples. Canvas still requires visual inspection and text alternatives. Physical phones, screen-reader user sessions, slower connections, native memory, peak builder RAM and contributor comprehension remain unverified. Readership, recent activity, multilingual gaps and maintenance evidence need independently dated sources and coverage checks before appearing on the map.
