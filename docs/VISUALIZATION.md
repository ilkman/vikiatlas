# A multiscale map of Turkish Wikipedia

[Build the map](NETWORK.md#optional-map) · [Data audit](VALIDATION.md#phase-4--snapshot-network) · [API](ARCHITECTURE.md#snapshot-contract) · [Credits](../frontend/public/THIRD_PARTY.md)

![Turkish dark theme showing community landmarks, example articles and a sample of 3,600 points](screenshots/network-map.png)

Local snapshot of the 1 December 2026 trwiki export. Titles and links by [Turkish Wikipedia contributors](https://tr.wikipedia.org/), acquired 24 December 2026 at 21:17:41 UTC. VikiAtlas selected the examples and computed positions. Follow page histories for attribution and preserve the [content notices](../frontend/public/THIRD_PARTY.md) including [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

## Reading the map

The previous overview put 12 anchors and a remainder on a ring. Opening an article replaced that geometry with another ring. The compact view remains useful for comparing directions. To carry context across searches the map assigns one position to each article for a particular layout generation.

1. Begin with the largest communities. An example title identifies a real page in each group. Templates can make a utility page such as *Otorite kontrolü* prominent. Select a community to inspect the available category evidence. An example can be unrelated to its group’s most frequent categories. Numbers identify groups, colors repeat and geometry is schematic. Proximity does not establish a link.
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

## Sensitivity to shared targets

The December export’s [pagelinks](https://www.mediawiki.org/wiki/Manual:Pagelinks_table) records destinations. The separate [templatelinks](https://www.mediawiki.org/wiki/Manual:Templatelinks_table) table records transclusions, including indirect uses. For this investigation only, verify the [same-run table](https://dumps.wikimedia.org/trwiki/20261201/trwiki-20261201-templatelinks.sql.gz) against the [manifest](https://dumps.wikimedia.org/trwiki/20261201/trwiki-20261201-sha1sums.txt) (SHA-1 `040f47c2a034fc99b33ea390710e7c167c33db71`). Match namespace-zero host IDs to indexed sources and namespace-ten targets by exact title through linktarget. Count distinct hosts that also link to each resolved article.

| Article destination | Template | Linking sources | Also transcluding | All indexed template hosts |
| --- | --- | ---: | ---: | ---: |
| Otorite kontrolü | Otorite kontrolü | 219,252 | 219,251 | 416,284 |
| Uluslararası Sanal Otorite Dosyası | Otorite kontrolü | 134,267 | 134,263 | 416,284 |
| Wayback Machine | Webarşiv | 146,816 | 146,706 | 146,838 |
| Uluslararası Standart Kitap Numarası | Kitap kaynağı | 51,771 | 47,725 | 62,560 |
| PubMed | Dergi kaynağı | 7,864 | 3,257 | 26,390 |
| Coğrafi koordinat sistemi | Koordinat | 78,714 | 52,659 | 78,107 |
| Wikimedia Commons | Commons kategori | 137,094 | 54 | 82,638 |

A source can use several templates and link directly to the same target. Some templates emit links conditionally or through other templates. Even near-total overlap cannot identify a particular link’s origin. Determining prose, reference or template origin requires additional revision and expansion evidence. These are exploratory pairs selected after inspecting hubs.

**Full-graph comparison.** Hold all 711,893 vertices, source/destination order, seed 42, two Leiden iterations and resolution 1 fixed. Each directed pair contributes a parallel undirected edge for clustering. Let d be the destination’s original incoming degree and N the indexed article count. Test the following projections, each independently. Evaluate cuts against all original directed pairs, even for the filtered trial. ARI is adjusted Rand agreement with the unit partition.

| Projection | Groups | Singles | Largest | Original pairs crossing groups | ARI | Same-category pairs together |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Unit weight | 332 | 143 | 201,005 | 4,888,872 | 1 | 86.73% |
| Drop 15 destination IDs | 374 | 199 | 133,858 | 5,642,413 | 0.661 | 86.15% |
| sqrt(500 / max(500, d)) | 366 | 143 | 162,408 | 5,784,155 | 0.632 | 84.75% |
| ln(1 + N / (1 + d)) | 339 | 143 | 134,088 | 6,045,669 | 0.678 | 85.05% |

For the removal stress test only, exclude 1,437,275 directed contributions by destination item. The authority set was Q118455746, Q54919, Q620946, Q36578, Q846596 and Q423048. The archive and citation set was Q648266, Q33057, Q131276, Q180686 and Q229883. The project and coordinate set was Q565, Q13679, Q2013 and Q22664. This drops genuine links too. Of the 201,005 articles originally together in group 1, the largest two fragments under removal contained 116,095 and 58,355. The other weights preserve every pair but also penalize common substantive destinations.

The last column counts pairs within each eligible category below, weighting by pair count and counting overlaps once per category. Divide the sum of m(m−1) across category/group cells by the sum of t(t−1) across category totals. Larger groups give higher agreement by chance. Uniform distinct-page baselines were 13.34%, 10.65%, 10.85% and 8.45% respectively. Large categories dominate, templates can affect both sides, and no independent topic labels were available. Keep unit weights for continuity. Neither a smaller largest group nor a lower cut establishes better interpretation. Change example ranking and expose supporting observations separately.

## Category evidence

The optional [summary builder](../scripts/map_evidence.py) rechecks the input hashes before and after scanning. Match each category target to a non-redirect namespace-14 page by exact title. Exclude pages marked `hiddencat`, titles containing taslak, vikipedi, vikiveri or şablon (case insensitive), and the broad Yaşayan insanlar and Anlam ayrımı sayfaları. This heuristic can exclude substantive categories and miss maintenance ones. Direct membership only, with no hierarchy traversal. Of 6,310,817 observed memberships, 3,080,103 passed these screens across 689,182 articles and 254,880 categories.

For each of the 64 displayed groups of size s, require at least five members, at least 1% of s and a share at least twice the snapshot rate. Rank by excess members m − s × t/N, ties by smaller target ID. Display up to three, including their group denominator and separate snapshot total. Blank evidence and unavailable inputs have different messages. All 64 groups had at least one result in this generation. The 145 observations included 140 with a category item ID. In 17 groups every displayed share was under 10%. These cutoffs are display choices, with no statistical confidence interpretation.

Examples illustrate the limits. In group 1, *Amerikalı kadın sinema oyuncuları* accounted for 2,541 of 201,005 pages (1.26%). Group 10 had 8,127 *NGC cisimleri* members among 12,056 pages (67.41%). The example article itself was outside the displayed category in 116 of 145 cases. Categories can overlap. Open the full category to inspect its actual members.

For a separate check on 24 December 2026 at 23:06:58 UTC, take the first 25 ranked communities with an item on their top category. One identified Wikidata read matched all 25 Turkish category sitelinks. Each had [instance of](https://www.wikidata.org/wiki/Property:P31) [Wikimedia category](https://www.wikidata.org/wiki/Q4167836). Only 12 had a non-deprecated item-valued [category’s main topic](https://www.wikidata.org/wiki/Property:P301) statement. The other 13 supplied none under this rule. This small, nonrandom check is separate from the export. Even a main topic describes that category alone. No current statements or generated topic labels are added to the snapshot.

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
| Original / extended file size in bytes | 1,874,993,152 / 1,918,820,352 |

Named anchor coverage and structural membership answer different questions. No topic labels were inferred. Reported modularity was 0.869913 at resolution 1 and 0.734904 at resolution 12. The objectives differ across resolutions. Category memberships and Wikidata IDs remain separate source evidence. A category can be hidden or used for maintenance, and an item ID alone says little about a group.

- Rank communities and regions by population. Pack the largest 160 communities and a combined small-group area. Pack up to 80 areas inside each, sharing space for the tail while retaining distinct IDs. Distribute articles around regional centers with seeded angular offsets and smooth shears. Round to integer positions on a 1,500,000 × 1,000,000 plane. Overlaps in projection remain possible.
- Rank example articles by harmonic mean of internal in-degree and out-degree within the relevant community or region. Break ties by greater global incoming degree and then smaller page ID. This reduces one-sided utility dominance. It can favor long lists and navigation templates. The two directions need not involve the same neighbor. Keep the largest 64 communities, 256 regions and 96 ordered intercommunity flows. Local peer links still use highest incoming degree then smallest page ID.
- Method 2 reduces the two shears and radial distortion, spreads points farther from regional centers and uses community means for camera targets. The example remains at its own position. Both refined builds yielded SHA-256 `b638f7a77f403da14b5ed3e73f2677ebcdf80da4bea64942b5dd441529e206e9` over placement rows ordered by page ID. Fields are page ID, x, y, zero-based community and region, external degree and local destination ID or zero, each little-endian signed 64-bit. This tests same-environment repeatability. Tile samples, camera centers and category evidence are outside this digest.
- All group and region assignments, external counts and peer IDs matched the original map. Every nonzero peer was a directed edge. A separate digest over all ordered (source, destination, first alias or zero) triples, little-endian signed 32-bit, agreed between source and copy. Independently counted all 145 displayed memberships and snapshot totals.

### Resource measurements

Local Windows, Python 3.14.4, igraph 1.0.0, NumPy 2.4.3. Launch a fresh builder process per copy. Include imports, backup, optional evidence scan, both partitions, placement, indexing, quick check and installation. Exclude the earlier SQL import. Wall time includes monitor startup and polling through exit. CPU is process time at completion. The first refinement preceded the final centroid and post-scan hash checks. Both produced identical examples and category rows. Other local work and filesystem caching varied.

| Build | Wall s | CPU s | Peak working set GiB | Peak private commit GiB | Peak observed output + journal bytes |
| --- | ---: | ---: | ---: | ---: | ---: |
| Original map | 161.30 | 158.27 | 10.47 | 11.73 | 1,918,277,136 |
| First refinement with categories | 204.74 | 201.25 | 10.52 | 11.78 | 1,918,816,256 |
| Final with categories | 187.98 | 184.27 | 10.52 | 11.78 | 1,918,838,288 |

Read Windows process high-water counters with GetProcessMemoryInfo, including native allocations. Immediately before graph construction the final process used 620,851,200 resident bytes. By return from the first graph construction and Leiden pass its resident high-water mark was 11,279,777,792 bytes, a rise of 9.93 GiB over that starting level. The second pass took it to 11,291,521,024 bytes. This measures the mixed native and Python phase. Native-only allocator attribution was unavailable. Private commit reached 12,647,133,184 bytes. These counters overlap.

A separate monitor polled file lengths approximately every 50 ms (3,665 samples in the final run). Short-lived peaks, allocated blocks and unrelated temporary files may differ. The final source, working output with journal and two compressed evidence inputs sum to 3,927,971,436 bytes at the observed peak. See [hosting implications](TOOLFORGE.md#snapshot-gate).

### Spatial sampling

Store a ranked prefix per tile at seven levels. A seeded draw gives 0.36% probability of priority before sorting the rest by descending incoming degree and ascending ID. This is a hub-biased sample. At level zero the 3,600 points cover 123 communities and 576 regions, up from 88 and 464 at the original 0.15%. At higher levels each tile contributes up to 1,200 points. A viewport query reads at most four tiles. The browser clips to the view and adds the selection separately.

| Level | 0 | 1 | 2 | 3 | 4 | 5 | 6 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Points across all tiles | 3,600 | 4,800 | 19,200 | 59,666 | 174,859 | 390,905 | 674,794 |

Zoom can change the sample. Across all levels 674,794 distinct articles appear as background points. The other **37,099** have positions and can still be located through title search and article navigation. No background layer represents a census. The prefix search itself has a pagination bound, so refine a broad prefix.

## Rendering choices

[Draw layers](../frontend/src/drawWorld.ts) consume the camera, selected relationships, landmarks and sampled points. [Projection and validation](../frontend/src/landscape.ts) are independent of [interaction state](../frontend/src/World.tsx). Requests are versioned, debounced and aborted when obsolete. Camera flights interpolate viewport spans over 200–640 ms and pull back on distant jumps. Reduced motion skips the flight. Portrait projection expands the vertical axis by up to 1.48×, using the same inverse for pointer and tile calculations. Labels reserve marker and control space. The overview fades aggregate arcs before regions appear. A per-destination limit thins background spokes while keeping selected paths intact. Controls and text remain HTML. Keep the compact SVG, Graphology model and lists available independently. Bounded drawing and offline positioning avoided a worker or new browser dependency. Revisit workers or GPU rendering if dense labeled scenes exceed the interaction budget.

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

Run `node scripts/benchmark_map.mjs 8000` against each local production build with the corresponding snapshot. These are medians across five fresh headless Edge contexts per size, reduced motion, loopback and provider calls blocked. The first four rows compare main at `ef7393d` with the first map at `58d138d`. The refined rows are a later run on the same machine. Readiness is navigation through overview mount and two frames, including the first tile for the map. The original phone starts with a list. For panning it switches to SVG. Pan measures 30 alternating synthetic arrow events through two frames per run. Heap is Chromium's approximate used JS heap. Transfer sums resource entries excluding the HTML document, without server compression.

| View | Ready ms | Fetches | Transfer bytes | JS heap bytes | Pan p95 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Original 1440 × 940 | 416.6 | 1 | 687,805 | 5,455,085 | 8.5 |
| Map 1440 × 940 | 472.9 | 2 | 971,929 | 6,803,101 | 8.7 |
| Original 390 × 844 | 409.3 | 1 | 687,805 | 5,364,163 | 8.5 |
| Map 390 × 844 | 470.6 | 2 | 971,929 | 8,080,911 | 8.5 |
| Refined 1440 × 940 | 511.5 | 2 | 992,514 | 7,463,866 | 8.5 |
| Refined 390 × 844 | 496.5 | 2 | 992,514 | 6,873,835 | 8.5 |

The original map added 284,124 transferred bytes and 56–61 ms locally. With Node gzipSync on the local bundles, total JavaScript grew from 153,539 to 153,771 bytes and CSS from 11,347 to 13,400 bytes. Removing the class-merging dependency offset most of the new lazy JavaScript. A separate animated İstanbul search trial over 850 ms had 4.3 ms p95 frame intervals on both sizes and maxima of 83.4 and 25.1 ms respectively. The desktop outlier warrants profiling on physical devices. Frame intervals omit input processing before the first frame and do not establish device frame rates.

In 16 paired snapshot views, the overview canvas grew from 44.3% to 55.8% of the 1440 × 940 viewport and from 42.7% to 55.4% at 390 × 844. This measures canvas rectangles, including floating controls. The refined build measured 155,792 JS and 13,995 CSS bytes with gzipSync. Both languages, both themes, widths down to 320 CSS pixels, keyboard navigation, reduced motion and failures received local checks. Axe found no violations on the 16 refined views. Canvas still requires visual inspection and text alternatives. Physical phones, screen-reader user sessions, slower connections, native-only memory attribution and contributor comprehension remain unverified. Readership, recent activity, multilingual gaps and maintenance evidence need independently dated sources and coverage checks before appearing on the map.
