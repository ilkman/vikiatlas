# VikiRadar · Local activity review

Open [VikiRadar](http://127.0.0.1:8000/#/radar) after the [local setup](../README.en.md). Use **Yeni maddeler / New articles** to check a first revision or **Tekrar değişenler / Repeated changes** to see edits to the same article. Choose **İncele / Inspect** for evidence and **Fark / Diff** for the complete comparison. Review status, patrol permissions and any action belong to Turkish Wikipedia.

## Read the sample

| Selection | Meaning |
| --- | --- |
| Article changes | Observed mainspace edits and creations excluding pages marked as redirects. Redirect status reflects retrieval and can change. |
| New articles | The subset reported as new. A first revision has no parent diff. |
| Repeated changes | Events on article page IDs with at least two observations in the 15-minute sample before local filtering. The queue counts events. Multiple edits imply no judgment about a page or contributor. |
| Log entries | Selected public deletion, restoration, move and protection actions including protection changes and removals. Check the linked log ID. A title may now refer to another page. |
| All activity | The union of supported events in namespaces 0, 1, 4, 10 and 14 (main, talk, Wikipedia, template and category). Includes redirects. |

Narrow by Turkish title substring, namespace, event, last 5/10/15 minutes of the displayed window, bot flag and minor flag. A flag describes the event. The minor filter excludes logs. Sort by time or Turkish title. Load 25 rows at a time. Queue counts cover the displayed sample before filters. The summary describes all matching records, including rows beyond the current page. Signed bytes measure net size change. A zero delta can accompany a substantial rewrite.

## Evidence contract

- The server reads [RecentChanges](https://www.mediawiki.org/wiki/API:RecentChanges) newest first. It fixes both UTC bounds before the first read and follows at most one validated continuation. Each page has at most 100 records. Unsupported log actions also consume space. A remaining cursor or omitted sensitive record marks the sample partial. Failed or inconsistent responses produce an error. Even an unclipped sample can miss delayed, hidden or subsequently removed records.
- Identity is (trwiki, rcid). Sort by event time then rcid, newest first. Identical duplicates collapse. A hidden copy removes a visible copy. Conflicting visible records fail validation. Revision rows carry page, revision, parent when present, bot, minor, redirect and byte lengths. Logs use a separate log ID. No page ID is invented for a deleted page.
- A revision read requires an observed event in the current shared sample. The server verifies both IDs, page and namespace, title, size, edit timestamp, parent relation and public visibility. A public edit summary can be shortened to 500 characters. For two wikitext revisions up to 65,536 combined bytes the preview removes the common prefix and suffix, then shows up to 320 characters on each side. Intervening unchanged text can remain. Common identifier patterns suppress excerpts. Large or unsupported comparisons retain native revision links. A disappearance, move or change in visibility can make inspection unavailable.
- The [privacy notice](../PRIVACY.md) describes visibility races and removal. Treat previews as transient. Keep [attribution](../frontend/public/THIRD_PARTY.md) when reusing text.

## Interruption and recovery

The local server has no ingestion loop. A visible tab checks again 20 seconds after a successful read. Concurrent readers join the same task and reuse a window for 15 seconds. The provider caps each activity response at 1 MiB and shares the [serial request budget](ARCHITECTURE.md). Failures use the provider retry rules plus browser backoff starting at five seconds and doubling to two minutes, extended by Retry-After.

The last successful window end is the tab’s checkpoint. Each read replaces the available sample. Rows missing from the new public response retire immediately. While rows remain, insertions wait behind a count of new records across queues. Accept them to advance the displayed list. Check the displayed interval separately from the latest retrieval. If all rows retire, the replacement window becomes the new view.

A pause, hidden tab, failed read, time regression, refresh interval over a minute or partial window without evidence of overlap raises an uncertainty notice. A cached repeat cannot close the interval. The notice spans interruptions until acknowledged. A later successful read cannot prove that every intervening event was seen. After 50 seconds without fresh data the last check becomes stale. After two minutes the tab clears the sample. Leaving the module stops polling and discards the checkpoint. Reopening starts a new sample without a claim about earlier coverage.

See [research](RESEARCH.md), [local validation](VALIDATION.md) and [future hosting gates](TOOLFORGE.md).
