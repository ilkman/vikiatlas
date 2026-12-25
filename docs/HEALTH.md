# Madde sağlığı · Article health

[Open locally](http://127.0.0.1:8000/#/health?title=Ferrari) · [Research](RESEARCH.md) · [Validation](VALIDATION.md) · [Privacy](../PRIVACY.md) · [Rights](../frontend/public/THIRD_PARTY.md)

**Türkçe** · Bir başlık arayın, madde sürümünü ve gözlem zamanını kontrol edin. İşaretin yanındaki bölüm adı kaynak kodundaki konumu gösterir. **Kaynaklar** içindeki sıra numaraları Vikipedi’nin ürettiği dipnot numaralarından farklı olabilir. **Karşılaştır** ile diğer dildeki yapıyı ve olası kaynakları inceleyin. Her iddiayı özgün kaynağından doğrulayın. Değişikliği Vikipedi’de kendiniz yapın.

## Investigate a request

Start from the book icon in Discovery, a focused article, a network article or an eligible VikiRadar revision. A title lookup follows redirects. A handoff with an expected page ID stops on a different ID. A new search can resolve the current title independently. Verify the article and revision again before editing.

| Evidence | What to check |
| --- | --- |
| Ek kaynak gerekli, Kaynaksız, Kaynak belirt | Read the marked section or nearby claim. Check existing references and seek independent support. A marker can be resolved, misplaced or indirect. |
| Düzenle, Taslak, Güncelle | Check local style, scope or a specific update request. Check the date of the underlying evidence. Revision age alone says nothing about currency. Only the generic stub template is covered. |
| Öksüz, Kategorisiz | Inspect backlinks and visible categories before proposing a link. Use [Discovery](DISCOVERY.md) for its stricter eligibility checks. A template alone cannot establish isolation or missing categories. |
| Ölü bağlantı | Inspect the cited publication and any saved copy in context. A marker is evidence of a reported issue. A timeout cannot settle availability. No external URL, DNS lookup, archive API or link checker runs here. |
| Seçkin madde, Kaliteli madde | Check the current community list. These template records do not constitute an independent assessment. |
| Outline and indexes | Read the lead and compare section scope. Check file purpose, license and credit. Navigation templates can contribute links and icons. Use the existing red-link check for exact missing-title evidence, then check alternative names, redirects, notability and sources. |

**Observation and interpretation.** The top-level page ID, project, revision and UTC retrieval time apply to every local row. The UI localizes the time. Indexed transclusions may lag the source. Literal locations require agreement with the canonical template index, including selected aliases and direct children of Çoklu sorun. A match without a location calls for verification. A marker in a section can concern the whole article. No score, editor assessment or publication action is produced.

## Reference inspection

The [reader](../backend/references.py) examines literal wikitext without executing Lua, expanding templates or rendering HTML. It counts ref tags by source section, including the lead and named calls. A section's bar excludes subsections. A definition in a list may be far from the claim. Group and name must match a unique definition for reuse. Identical trimmed bodies point to their first occurrence. Similar titles alone never establish duplicates. Numeric-only names, conflicting definitions, unsupported attributes, ambiguous fields and unresolved calls need manual review.

Inspect up to 100 tags, 40 located markers and 60 outline rows including the lead. Counts can exceed the detail window. Partial results include clipping, some unresolved template locations and differences between raw ref starts and parsed tags. Comments and literal examples can trigger that warning. Individual fields can also be unavailable. A missing-title prompt checks recognized parameter spellings on one supported template. It can miss aliases or flag a valid alternative style. Plain references, multiple citations in one note, indirect tags, parser functions, malformed markup and stand-alone bibliographies limit recall.

The comparison uses literal title and date fields next to a shared normalized DOI or ISBN. DOI recognition is conservative. ISBN-10 check digits are verified before conversion to ISBN-13. Checksum-valid 978 and 979 identifiers can still be unassigned. A publication can cover different pages or versions. Compare editions and check the claim itself. Archive fields indicate supplied metadata only. External research links require a separate user action. No registry result or archive copy is inferred.

## Compare one other article

Choose a sampled link and explicitly inspect its current Turkish target, or select English or German under Compare. Linked articles can be unrelated. A redirect back to the same page is excluded. The comparison shows identifier matches and up to ten candidate sources from recognized title or identifier fields. An editor must read them independently.

The language view checks the Turkish sitelink and the selected counterpart's item ID and title. A missing sitelink, a linked but unavailable report and a failed join are different outcomes. The page revisions, Wikidata sitelinks and up to five non-deprecated P18 file statements are separate observations. P18 has its own acquisition time. The Commons sitelink may be a category. Verify file licenses and actual use. Outline charts share a scale across the pair. Compare scope, terminology and sources before proposing expansion. Different counts cannot establish a gap. Follow local translation and attribution procedures, including source revision and authors.

## Current markers on the dated map

On a snapshot article map choose **Bakım şablonlarını denetle / Check maintenance templates**. One query checks the center and up to the first 24 displayed neighbors. The list counts matched page identities, groups template records by name and shows all hits, including off-screen points. A page may match multiple filters. Square markers preserve the existing coordinates. Use Fit neighbors or follow a text link. Changing the filter makes no provider request.

The layer requires both ID and exact title. Missing, moved, ambiguous, redirected, hidden or inconsistent pages can reduce coverage. A changed revision is labeled. Check the current revision link. Neither a square nor an empty result establishes the historical state. The pre-existing low-connectivity layer uses dated directed edges. No background crawl, project-wide extrapolation or automatic refresh occurs.
