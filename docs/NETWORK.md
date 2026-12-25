# Bilgi ağı · Snapshot network

[Setup](DEVELOPMENT.md) · [Evidence and benchmarks](VALIDATION.md#phase-4--snapshot-network) · [Design](ARCHITECTURE.md) · [Research](RESEARCH.md) · [Rights](../frontend/public/THIRD_PARTY.md)

**Yerel kullanım** · [Bilgi ağı](http://127.0.0.1:8000/#/network) tarihli bir Türkçe Vikipedi dökümünü kullanır. Başlık arayın veya bir grubu açın. Madde sayfasında hedef seçerek yönlü bir yol arayın. Eksik bağlantı kaydı, katkı gereksinimi veya kayda değerlik kanıtı değildir. Güncel durumu Vikipedi’de doğrulayın.

## Try it locally

Map navigation and tiles require no provider. An optional [maintenance check](HEALTH.md) runs only when requested on the article map. It sends at most 25 page IDs, pairs exact IDs and titles and reports the matched denominator separately from snapshot counts. It does not update the database.

The existing home, discovery, focused atlas and VikiRadar work without the snapshot. Follow the [quick start](../README.en.md#quick-start) first. Use private local storage, outside the web roots, with room for SQLite sorting, a failed build and any previous generation. Plan for **at least 10 GB free** as a working estimate for one December-sized build. Keep the temporary directory on a fast local volume. Use one writer.

1. In a private directory such as the ignored `tmp/bulk`, put files from **one** completed [trwiki run](https://dumps.wikimedia.org/trwiki/20261201/). Download sequentially via HTTPS following [download guidance](https://meta.wikimedia.org/wiki/Data_dumps). Keep the original `trwiki-20261201-TABLE.sql.gz` names. Save [the SHA-1 manifest](https://dumps.wikimedia.org/trwiki/20261201/trwiki-20261201-sha1sums.txt) as `sha1sums.txt`. The official digests check download integrity. Use a trusted source and directory.
2. Required tables are `page`, `redirect`, `linktarget` and `pagelinks`. With `--extra`, also supply `categorylinks` and `page_props`. Older runs can expire. Use an available dated directory and substitute the same date throughout. New schemas or dump formats require review.
3. Activate the virtual environment. From the repository root run the following. Omit `--extra` for the four-table variant. The sample audit requires the extras and a sufficiently large matching panel.

~~~sh
python -m scripts.import_atlas tmp/bulk 20261201 tmp/verified.sqlite --extra
python -m scripts.audit_atlas tmp/bulk 20261201 tmp/verified.sqlite
python -m scripts.benchmark_atlas tmp/verified.sqlite
~~~

4. In PowerShell set `$env:VIKIATLAS_SNAPSHOT="tmp/verified.sqlite"`. For POSIX shells use `export VIKIATLAS_SNAPSHOT=tmp/verified.sqlite`. Start or restart the [local server](DEVELOPMENT.md#development-loop). Open [Network](http://127.0.0.1:8000/#/network). These views perform local reads only. The optional [live audit](DEVELOPMENT.md#explicit-live-checks) and handoffs to other modules have separate data paths.

## Optional map

**Harita** · Doğrulanan dizinden ayrı bir kopya oluşturun. Aşağıdaki işlemler yüksek bellek gerektirir. Sunucuyu yeni dosyayla başlatın. Haritada önce bir topluluk seçin, ardından bir bölgeye yakınlaşın. Etiketler örnek madde başlıklarıdır. Haritadaki noktalar örneklemdir. İsteğe bağlı kategori özeti için `--extra` ile içe aktarın, sonra aşağıdaki komuta `--evidence tmp/bulk` ekleyin. Kategoriler örtüşebilir ve örnek maddeyi içermeyebilir. Q kimliği kategoriye aittir. Bir başlığı bulmak için üstteki arama alanını kullanın.

After the audit, run this once on a high-memory workstation. Keep room for another full copy, temporary files and the original. The builder holds the entire edge array and a native graph in memory. The [measured build](VISUALIZATION.md) reached 10.52 GiB resident and 11.78 GiB private commit. Allow headroom above both. These observations establish no portable minimum. Skip this step on constrained machines. The web server needs none of these additional packages.

~~~sh
python -m pip install -r requirements-layout.txt
python -m scripts.layout_atlas tmp/verified.sqlite tmp/landscape.sqlite
~~~

For optional [category evidence](VISUALIZATION.md#category-evidence), append `--evidence tmp/bulk` to the builder command above. This requires an `--extra` import and its exact compressed `page` and `page_props` inputs. Use only a trusted, private dump directory. No template table or online service is needed. The map also works without the flag. Existing layouts require rebuilding to get the new sampling and evidence.

Set `VIKIATLAS_SNAPSHOT` to `tmp/landscape.sqlite` as in step 4 and restart. Use a fresh private output path each time. The builder copies the original read-only, checks the new index and publishes it using the same sibling file convention as the import. If interrupted, follow the building file recovery instructions below. To revert, select the original verified index and restart. Include all copies in any removal or suppression response.

- Select a community to see its category shares when available. They may overlap or exclude the example article. A category link opens the entire category in this snapshot. Q IDs open the category’s Wikidata record. Use **Details** to widen the desktop map or restore its inspector. On phones use the category shortcut below the selected map.
- Choose a community example or use **Visible articles** to browse the current sample and landmarks. Zoom to reveal regions and then article titles. Drag to pan, use the minimap or focus either surface and press the arrow keys. Use + and − to zoom and Home to reset. Reduced motion skips camera flights.
- Type a title in the top search box. Press Down and Enter to move to a suggestion or submit for results. Article and path points load independently of the background sample. **Fit neighbors** brings the current page into view. **Neighbors** and **List** offer compact and text views. **Anchors** and **Anchor list** retain the original overview.
- Change the background measure or adjust labels and lines in **Display**. Incoming and outgoing counts use the whole index. External counts include outgoing links to other detected communities. Low incoming counts filter the sample. Use the anchor lists for the separate paginated low-degree query. See [sampling and interpretation](VISUALIZATION.md).

## Explore and verify

- In the anchor view, select a group. Its number counts assigned articles. Arrows count **directed pairs** going to each other group. Width scales with the square root of the count relative to the largest shown. Intra-group links are included in totals and the matrix, omitted on the map. Group bars show shares of all articles. A group can have an anchor that itself belongs to another group.
- Open a group, or search for a title or a resolved alias. Search uses Turkish-aware prefix matching. Membership and neighborhoods page by numeric IDs. Try **0–1 incoming links** to inspect low observed in-degree and follow the separate orphan report to check current evidence. Counts include mutual edges. Recheck all tasks, including red links and maintenance requests, before acting.
- Select an article. In the compact graph, blue double arrows mean mutual, teal arrows point away from the center and amber arrows point toward it. Incoming-only and outgoing-only filters exclude mutual neighbors. Dashed rays include redirect resolution. **List** gives the full title and the first alias per direction where needed. Choose 12, 24 or 48 neighbors per page. The center number counts visible neighbors. Follow a neighbor to move another hop. Back restores the previous query.
- Pan by dragging or pressing arrow keys with the graph focused. Use +, − and Home for zoom and reset. Tab to a node and press Enter. The same destinations are in the text views. Without a layout the default on narrow phones is List. On the detail card, search for a destination and select a hit. A found path is shortest in this directed snapshot. An interrupted search gives no negative evidence.
- The focused atlas samples current article evidence differently and excludes redirect neighbors. Discovery rechecks a single source for missing titles. VikiRadar opens with a title substring filter on its current activity sample. A title may have moved or been reused. Compare page IDs and revisions. No action edits or publishes on Wikipedia.

## Import and recovery

[Reader](../scripts/dump_rows.py) → [staging](../scripts/import_atlas.py) → [serving index](../scripts/publish_atlas.py) → [bounded queries](../backend/snapshot.py).

- Verify the input set before and after staging. Stream gzip tuples without executing SQL. Check column order, field count, escaping and tuple boundaries. This reader targets the measured one-tuple-per-line dialect. Reject rows over 1 MiB and identifiers outside the 20 million trwiki array budget. Limit the staging cache target to 96 MiB and use external sorts. Cache targets are not process memory limits.
- A source is an extant, non-redirect namespace-zero page, including disambiguations and short pages. This definition differs from official article statistics. Preserve page ID, exact display title and latest revision from the page table. Join namespace-zero targets by title and resolve up to eight local redirect hops, ignoring fragments. Drop loops, unavailable endpoints, cross-wiki destinations and self-links. Count excluded rows by the first applicable rule. Deduplicate ordered pairs, preferring direct evidence, otherwise the smallest first alias page ID. The graph loses alternate spellings of the same edge. An unmatched title in a dump cannot prove a current red link.
- The importer commits each dimension and checkpoints link rows in million-row transactions with their counters and uncompressed position. Rerun the same command after interruption. Gzip seeking may replay decompression. A failed dimension restarts at its beginning. Preserve the stage and its journal for SQLite recovery. Never change files or share staging across writers during a run. Discard the stage after a source change, corruption or failed post-import digest check.
- Publication builds a fresh sibling `.building.sqlite`, checks totals and SQLite consistency, then installs it without overwriting an existing file. On Windows this uses rename. POSIX needs local hard-link support. After an interrupted publication, stop the writer, inspect and remove only the unfinished building file and its journal, then rerun. A complete stage can recreate the index. Do not serve staging. Verify with the audit before switching the environment variable and restarting. Use a fresh basename per generation. A different version rejects old continuations. Remove the variable and restart to disable. Only roll back to a safe generation.
- Purge inputs, staging files, old snapshots, copies and temporary artifacts once unnecessary. If suppression or removal is suspected, disable the affected generation first, follow [private reporting](../SECURITY.md) and rebuild from verified safe material. No automatic revocation or live synchronization exists.

## Local update experiment

[Replay](../scripts/replay_atlas.py) accepts private UTF-8 JSON Lines of **complete reconciled page observations**. The first batch seeds a small independent baseline. Repeat the same 64-character lowercase hex baseline ID. Sequence numbers are contiguous local reconciliation checkpoints, never Wikimedia event IDs. Use only public, authorized mainspace records or synthetic fixtures. For example, save these synthetic lines under `tmp/replay.jsonl`.

~~~json
{"project":"trwiki","baseline":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","sequence":1,"records":[{"id":1,"title":"A","revision":1,"links":["B"]}],"removed":[]}
{"project":"trwiki","baseline":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","sequence":2,"records":[{"id":2,"title":"B","revision":2,"links":[]}],"removed":[]}
~~~

Run `python -m scripts.replay_atlas tmp/replay.jsonl`. A changed record replaces that page by ID. Use `redirect` instead of `links` for a redirect and list withdrawn IDs in `removed`. The replay re-resolves all local references for each accepted batch, including moves and changes to redirect chains. It ignores identical retries, rejects conflicting IDs, gaps and mixed baselines, and supports restarting from the beginning. Limits are 1 MiB per line, 4,096 current pages, 100,000 current link observations and 10,000 distinct batches. It prints counts and never modifies a serving file.

For a future worker, treat recent changes as invalidations. Minimize events to wiki, cursor, timestamp and affected identifiers. Deduplicate, coalesce, then read complete affected page states and title dependents. Reconcile late events against current visibility even after a newer revision. Stage the complete replacement and durable cursor together. On downtime, replay from the last durable cursor, reconcile an overlapping window, and block promotion on gaps or unresolved suppression. Rebaseline when replay is incomplete. An isolated change event cannot establish a changed link. Operator access, lag measurements, retention rules and recovery drills are still required.
