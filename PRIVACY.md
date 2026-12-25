# Privacy and data flow

**Yerel kullanımda** atlas ve katkı merkezi aramaları VikiAtlas sunucusuna gider. Gerektiğinde sunucu Wikimedia’dan veri ister. VikiRadar filtreleri sekmede kalır. Sürüm incelemesi seçilen kaydın numarasını sunucuya gönderir. Kaydedilen maddeler ve tercihler tarayıcınızda kalır. Paylaşmadan önce bağlantıları, ekran görüntülerini ve günlükleri kontrol edin. [Özel bildirim](SECURITY.md).

This describes the [local build](README.en.md). No public deployment, user accounts, analytics, advertising, tracking cookies or server-side user profiles are configured. Avoid entering sensitive information even on a local instance.

## In the browser

| Data | Location and controls |
| --- | --- |
| Saved article IDs and titles, interface language and theme | Origin-specific local storage under `va1.saved`, `va1.lang` and `va1.theme`. They can survive a restart and are accessible to others using the same profile. Remove individual saves or clear site data for that origin to remove all three. No server sync. |
| Up to 30 unique articles opened in the atlas | Application memory in the tab. Clear **Geçmiş / History** or reload. |
| Visited routes, titles and filters | URL fragments can appear in history, synced tabs, clipboard links and screenshots. Clearing in-app history does not clear these. Use browser controls and inspect links before sharing. |
| Static assets | The browser can cache the app, fonts, image and dated İstanbul example. Clear site data and cache to remove local copies. |

The browser loads resources from the same origin. Following a link to Wikipedia, GitHub or another site makes a separate request subject to that site’s policy. The FastAPI build sends a no-referrer policy. The language and theme do not change the source wiki.

## Server and Wikimedia

1. The URL fragment is not sent in the initial HTTP request. The app reads it and sends relevant values in same-origin GET requests. Opening Home requests citation suggestions. Typing in search can send a prefix before submission. Graph and discovery requests include article titles, task types, terms, categories or offsets. URLs and network addresses can be visible to the server and intermediaries.
2. On a cache miss the [backend](backend/mediawiki.py) requests public data over HTTPS from [Turkish Wikipedia](https://tr.wikipedia.org/w/api.php). Wikimedia can see the server’s outgoing address, project User-Agent and query parameters, including derived article titles. When run locally the outgoing address can be your own. Browser cookies, credentials and client IP headers are not forwarded. A shared request can finish after you leave. See the [Wikimedia privacy policy](https://foundation.wikimedia.org/wiki/Policy:Privacy_policy).
3. API responses use `Cache-Control: no-store`. Separately, one server process shares up to 256 successful results and normalized request keys. Searches can be reused for 90 seconds, discovery for five minutes and graphs for ten. Expiry prevents reuse. Removal happens on subsequent cache access, eviction or process exit. Rate limits count operations and times without visitor IDs. There is no application database or durable query history.

## Madde sağlığı · Article health

Madde başlığı Türkçe Vikipedi’ye iletilebilir. Dil karşılaştırması seçildiğinde sunucu Vikiveri’ye ve seçtiğiniz Vikipedi sürümüne bağlanır. Haritadaki isteğe bağlı bakım denetimi en çok 25 sayfa kimliği gönderir. Kaynak adreslerini sınamayız.

Article and related-title lookups use Turkish Wikipedia. A comparison sends a public item ID to Wikidata and can send its sitelink title to English or German Wikipedia. The optional map check sends selected page IDs to Turkish Wikipedia. The underlying snapshot and camera still work offline. No publisher, archive, metadata search engine or Commons media file is contacted automatically. Following a research link can disclose a title or identifier to that site.

Current public wikitext and revision checksums pass through process memory. The shared cache holds validated derived observations and keys for reuse for 60 seconds under the eviction rules above. The tab stops displaying reports after about two minutes. Timers may be delayed. No durable reference corpus, external URLs for testing, author profiles or new browser storage are created. Public fields can contain personal data and visibility can change after retrieval. For a removal, close the view, stop the affected path, clear process caches and review retained copies as described for VikiRadar.

## Bilgi ağı · Local snapshots

**Bilgi ağı** sorguları yerel veritabanında çalışır. Vikipedi’ye veya diğer modüllere geçtiğinizde güncel sorgular yapılabilir. Dökümleri ve veritabanını özel bir dizinde tutun.

The [optional importer](docs/NETWORK.md) stores public structural data. Dumps and staging can include unrelated namespaces, user-page titles, missing titles, binary sort keys and material that later disappears. Restrict local access. The serving database keeps only derived article data, resolved aliases, category titles and memberships, revision and item IDs, counts, provenance and links. Titles can identify people. No visitor queries are written to it. Remove raw files and stale generations when no longer needed. Disable and purge affected copies on suppression or removal concerns, including screenshots and backups. A snapshot cannot automatically detect later removals.

The server reads a configured file for network searches, filters and paths. These same-origin GET requests can expose terms, numeric IDs and snapshot versions to intermediaries. No browser query is forwarded by this endpoint. Downloading dumps or explicitly running the separate Wikidata audit discloses the operator’s address and requested files or public item IDs to Wikimedia. The small replay experiment uses private local input and keeps results in process memory only.

## VikiRadar

- While visible and running, the tab periodically requests the same public activity window as every other tab. Filter text stays in application memory until changed or reloaded. Leaving the module discards the activity view. Filters survive in-app navigation. The browser keeps at most two samples of up to 200 rows each. It drops missing rows on reconciliation and clears an unrefreshed sample after roughly two minutes. Timers may be delayed while a device sleeps.
- The server requests selected namespaces, excluding user and user talk. It does not request actor fields, retain checksums or forward log parameters. It shares validated event metadata for 15 seconds under the cache removal rules above. Public page titles, IDs and times can still identify people indirectly.
- **Inspect** sends a recent change ID in a GET URL. The server checks current sample membership, then asks Wikimedia for specific public revision IDs. Small comparisons can bring both revisions’ source text into process memory. Only the selected public summary and bounded text excerpts can reach the tab. Concurrent requests can share work. No inspection response enters the server result cache or local storage. Previews clear on close, tab hiding or after about 45 seconds. Common address and temporary account patterns are screened. Free text can still contain personal information.
- Visibility can change after retrieval. The application cannot recall content already delivered. For a removal concern close the view and [report privately](SECURITY.md). Operators should stop the affected path, clear process state, verify source visibility and review any copies before restoring access. No durable activity history, editor profiles or individual risk scores are created.

## Logs and publication

The documented Uvicorn command and [Procfile](Procfile) disable access logs. The application does not intentionally record raw queries. Development servers, error traces, proxies, network operators and hosting infrastructure can still record addresses or URLs. Debug logs and browser traces may include response bodies. No external retention period can be promised. Before hosting, verify and document the operator, proxy behavior, retention, access, removal process and contact route in the [hosting checklist](docs/TOOLFORGE.md).

Public GitHub issues, commits, PRs and CI output are separate from the app. Redact examples before posting. The [example and screenshots](frontend/public/THIRD_PARTY.md) are dated public data and can outlast changes on Wikipedia. For accidental disclosure or material that needs removal, [report privately](SECURITY.md) without repeating the sensitive content.
