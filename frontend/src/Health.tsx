import { useState } from 'react'
import { ArrowUpRight, BookOpen, ChevronRight, Quote, RefreshCw, Waypoints } from 'lucide-react'
import { Search } from './Search'
import { Button } from './ui/button'
import { articleUrl, revisionUrl, timestamp, wikiUrl } from './data'
import { atlasLink, discoveryLink, feed, healthLink } from './routes'
import { healthCopy, tasks, type HealthCopy } from './healthCopy'
import {
  type Comparison,
  type Report,
  type Edition,
  type Reference,
  flags,
  identifier,
  matches,
  shared,
  validReport,
} from './healthData'
import { useEvidence } from './useEvidence'
import type { Copy, Language } from './i18n'

type View = { lang: Language; t: Copy; c: HealthCopy; r: Report }
const outside = { target: '_blank', rel: 'noreferrer' }
const hosts = { trwiki: 'tr.wikipedia.org', enwiki: 'en.wikipedia.org', dewiki: 'de.wikipedia.org' }
const wiki = (r: Report) => 'https://' + hosts[r.project] + '/w/index.php?'
const itemUrl = 'https://www.wikidata.org/wiki/'
const section = (r: Report, i: number, c: HealthCopy) =>
  i === 0 ? c.lead : r.sections[i]?.title || '§ ' + i
const titleQuery = (title: string) => '?' + new URLSearchParams({ title })
const tabs = ['overview', 'sources', 'compare'] as const
function Credit({ r, t, c, lang }: View) {
  return (
    <div className="proof">
      <a {...outside} href={wiki(r) + 'oldid=' + r.revision}>
        {r.project} · {t.revision} {r.revision} ↗
      </a>
      <span>
        {t.sampleTime} · <time dateTime={r.fetched_at}>{timestamp(r.fetched_at, lang)}</time>
      </span>
      <details>
        <summary>{c.methods}</summary>
        <p>
          {c.revision} · {timestamp(r.timestamp, lang)} · #{r.id}
        </p>
        <p>{c.limits}</p>
        <a href={wiki(r) + new URLSearchParams({ title: r.title, action: 'history' })} {...outside}>
          {c.attribution}
        </a>{' '}
        ·{' '}
        <a href="https://creativecommons.org/licenses/by-sa/4.0/" {...outside}>
          CC BY-SA 4.0
        </a>
        {r.tags.length > 0 && (
          <p>
            {c.index} · {r.tags.join(' · ')}
          </p>
        )}
      </details>
      {r.partial && <p className="scope-note">{c.cut}</p>}
    </div>
  )
}
function Wait({
  state,
  t,
  c,
}: {
  state: { error?: keyof Copy; expired: boolean; retry: () => void }
  t: Copy
  c: HealthCopy
}) {
  return (
    <p role="status">
      {state.expired ? c.stale : t[state.error ?? 'loading']}{' '}
      {(state.expired || state.error) && (
        <Button variant="outline" onClick={state.retry}>
          {t.retry}
        </Button>
      )}
    </p>
  )
}
export function Health({
  t,
  lang,
  title,
  expected,
}: {
  t: Copy
  lang: Language
  title: string
  expected: string | null
}) {
  const c = healthCopy[lang]
  const state = useEvidence<Report>(titleQuery(title), validReport)
  const [tab, select] = useState<(typeof tabs)[number]>('overview')
  const [review, setReview] = useState(false)
  const r = state.data
  const view = r && { r, t, c, lang }
  return (
    <main tabIndex={-1} className="health">
      <div className="research">
        <div className="research-head">
          <h1>
            <BookOpen size={23} />
            {t.health}
          </h1>
          <Search t={t} lang={lang} open={(value) => (location.hash = healthLink(value))} />
        </div>
        {!r || !view ? (
          <Wait state={state} t={t} c={c} />
        ) : expected !== null && String(r.id) !== expected ? (
          <p role="alert">
            {c.mismatch}{' '}
            <a href={wikiUrl(title)} {...outside}>
              {title} ↗
            </a>
          </p>
        ) : (
          <div className="research-body">
            <div className="dossier">
              <div className="origin">
                trwiki · #{r.id}{' '}
                <Button size="icon" aria-label={t.refresh} title={t.refresh} onClick={state.retry}>
                  <RefreshCw size={16} />
                </Button>
              </div>
              <h2 lang="tr">{r.title}</h2>
              {r.redirected_from && (
                <p>
                  {t.via} · {r.redirected_from}
                </p>
              )}
              <div className="paper-counts">
                <div>
                  <strong>{r.section_count}</strong>
                  {c.sections}
                </div>
                <div>
                  <strong>{r.ref_count}</strong>
                  {c.refs}
                </div>
              </div>
              <Credit {...view} />
              <div className="handoffs">
                <a href={articleUrl(r)} {...outside}>
                  {c.current}
                  <ArrowUpRight size={16} />
                </a>
                <a href={atlasLink(r.title)}>
                  {t.explore}
                  <ChevronRight size={16} />
                </a>
                <a href={'#/network?view=article&id=' + r.id}>
                  {t.network}
                  <Waypoints size={16} />
                </a>
              </div>
            </div>
            <div className="paper">
              <div className="paper-tabs" role="group" aria-label={t.health}>
                {tabs.map((k) => (
                  <button
                    key={k}
                    aria-pressed={tab === k}
                    onClick={() => {
                      setReview(false)
                      select(k)
                    }}
                  >
                    {c[k]}
                  </button>
                ))}
              </div>
              {tab === 'overview' ? (
                <Overview
                  {...view}
                  showRefs={() => {
                    setReview(true)
                    select('sources')
                    document.querySelector<HTMLElement>('.paper-tabs button:nth-child(2)')?.focus()
                  }}
                />
              ) : tab === 'sources' ? (
                <References {...view} review={review} />
              ) : (
                <Compare {...view} />
              )}
            </div>
          </div>
        )}
      </div>
    </main>
  )
}

function Overview(props: View & { showRefs: () => void }) {
  const { r, t, c, lang } = props
  const tags = r.tags.filter((v) => Object.hasOwn(tasks, v))
  const badges = r.tags.filter((v) => v === 'Kaliteli madde' || v === 'Seçkin madde')
  const check = r.references.filter(flags)
  return (
    <>
      <section>
        <h2>{c.opportunities}</h2>
        <p>{tags.length ? c.instruction : c.none}</p>
        {tags.map((tag) => {
          const markers = r.markers.filter((m) => m.template === tag)
          return (
            <article className="finding" key={tag}>
              <span className="symbol">
                <Quote size={17} />
              </span>
              <div>
                <small>{c.observed}</small>{' '}
                <a lang="tr" {...outside} href={wikiUrl('Şablon:' + tag)}>
                  {tag} ↗
                </a>
                <p>
                  {markers.length || (tag === 'Ölü bağlantı' && r.references.some((v) => v.dead))
                    ? tasks[tag][lang === 'tr' ? 0 : 1]
                    : c.unresolved}
                </p>
                <div className="locations">
                  {markers.map((m, i) => (
                    <span key={i} title={m.spelling}>
                      {section(r, m.section, c)}
                      {m.spelling !== tag ? ' · ' + m.spelling : ''}
                    </span>
                  ))}
                  {tag === 'Ölü bağlantı' &&
                    r.references.map((v, i) => v.dead && <span key={i}>#{i + 1}</span>)}
                </div>
                <details>
                  <summary>{t.evidence}</summary>
                  <a {...outside} href={revisionUrl(r.revision)}>
                    {t.revision} {r.revision} ↗
                  </a>{' '}
                  · {c.index} · {tag}
                  <p>
                    {c.where} ·{' '}
                    {markers.map((m) => m.spelling + ' (§ ' + m.section + ')').join(', ') ||
                      c.unknown}
                  </p>
                  <p>{c.limits}</p>
                </details>
              </div>
            </article>
          )
        })}
        {check.length > 0 && (
          <button className="review-link" onClick={props.showRefs}>
            {c.suggestion} · {c.sources} ({check.length}) →
          </button>
        )}
        {badges.length > 0 && (
          <p>
            {c.status} · {c.assessment}{' '}
            {badges.map((name) => (
              <a key={name} {...outside} href={wikiUrl('Vikipedi:' + name + 'ler')}>
                {name} ↗{' '}
              </a>
            ))}
          </p>
        )}
      </section>
      <section>
        <h2>{c.structure}</h2>
        <p>{c.outline}</p>
        <Outline {...props} />
      </section>
      <section>
        <h2>{c.context}</h2>
        <p>{c.scope}</p>
        {(['categories', 'images', 'links'] as const).map((key) => (
          <details key={key} className="index-list">
            <summary>
              {c[key]} · {r[key].length}
              {r.clipped.includes(key) && '+'}
            </summary>
            {r[key].map((label) => (
              <a key={label} href={wikiUrl(label)} {...outside}>
                {label} ↗
              </a>
            ))}
          </details>
        ))}
        <p>
          {c.judgment} · {c.alternate} <a href={discoveryLink(feed('red', r.title))}>{t.red} →</a>
        </p>
        <p>
          {c.rights}{' '}
          <a
            {...outside}
            href={
              'https://commons.wikimedia.org/wiki/Special:MediaSearch?' +
              new URLSearchParams({ search: r.title, type: 'image' })
            }
          >
            {c.commons} ↗
          </a>
        </p>
      </section>
    </>
  )
}

function Outline({ r, c, other }: { r: Report; c: HealthCopy; other?: Report }) {
  const [all, set] = useState(false)
  const max = Math.max(1, ...[...r.sections, ...(other?.sections ?? [])].map((s) => s.refs))
  return (
    <div className="outline-chart">
      {r.sections.slice(0, all ? 60 : 7).map((s, i) => (
        <div key={i}>
          <span style={{ paddingInlineStart: Math.max(0, s.level - 2) * 12 }}>
            {section(r, i, c)}
          </span>
          <span aria-hidden="true">
            <i style={{ width: (s.refs / max) * 100 + '%' }} />
          </span>
          <b>
            {s.refs}
            <span className="sr-only"> {c.refs}</span>
          </b>
        </div>
      ))}
      {r.sections.length > 7 && (
        <button aria-expanded={all} onClick={() => set(!all)}>
          {all ? '−' : '+'} {c.sections} ({r.sections.length - 1})
        </button>
      )}
    </div>
  )
}
function Citation({ entry: v, c }: { entry: Reference; c: HealthCopy }) {
  return (
    <>
      <strong>{v.title || v.template || c.unparsed}</strong>
      {v.date && ' · ' + v.date}
      {v.doi && <span className="block">DOI · {v.doi}</span>}
      {v.isbn && <span className="block">ISBN · {v.isbn}</span>}
    </>
  )
}
function References(v: View & { review: boolean }) {
  const { c, r, lang } = v
  const filters = {
    all: () => true,
    review: flags,
    reused: (x: Reference) => x.reuse,
    ids: identifier,
    archive: (x: Reference) => x.archive,
  }
  const [f, set] = useState<keyof typeof filters>(v.review ? 'review' : 'all')
  const [related, choose] = useState('')
  const [candidate, pick] = useState('')
  const state = useEvidence<Report>(related ? titleQuery(related) : '', validReport)
  const rows = r.references
  return (
    <section>
      <h2>
        {c.sources} · {rows.length}
        {r.ref_count > rows.length && '+'}
      </h2>
      <p>
        {c.referenceNote} {c.warning}
      </p>
      <details className="related">
        <summary>{c.next}</summary>
        <p>{c.scope}</p>
        <select
          aria-label={c.related}
          value={candidate}
          onChange={(e) => {
            pick(e.target.value)
            choose('')
          }}
        >
          <option value="">{c.related}</option>
          {r.links
            .filter((l) => l !== r.title)
            .map((l) => (
              <option key={l}>{l}</option>
            ))}
        </select>
        <Button size="sm" variant="outline" disabled={!candidate} onClick={() => choose(candidate)}>
          {c.load}
        </Button>
        {related &&
          (state.data?.id === r.id ? (
            <p>{c.self}</p>
          ) : state.data ? (
            <>
              <a href={healthLink(state.data.title, state.data.id)}>{state.data.title} →</a>
              <Credit {...v} r={state.data} />
              <Pairs {...v} other={state.data} />
            </>
          ) : (
            <Wait {...v} state={state} />
          ))}
      </details>
      <div className="ref-filters">
        {(Object.keys(filters) as (keyof typeof filters)[]).map((k) => (
          <button key={k} aria-pressed={f === k} onClick={() => set(k)}>
            {c[k]} · {rows.filter(filters[k]).length}
          </button>
        ))}
      </div>
      {!rows.some(filters[f]) && <p role="status">{c.empty}</p>}
      {rows.map((entry, i) => {
        if (!filters[f](entry)) return null
        const first = shared(entry, rows.slice(0, i))
        const source = entry.reuse ? rows[entry.reuse - 1] : entry
        return (
          <article className="ref-row" key={i}>
            <b>#{i + 1}</b>
            <div>
              <small>
                {section(r, entry.section, c)} {entry.template && ' · ' + entry.template}
              </small>
              <div>
                {entry.reuse && (
                  <span>
                    {c.reused} · #{entry.reuse} ·{' '}
                  </span>
                )}
                <Citation entry={source} c={c} />
              </div>
              {entry.archive && <small>{c.archive}</small>}
              {entry.dead && (
                <p>
                  {tasks['Ölü bağlantı'][lang === 'tr' ? 0 : 1]}{' '}
                  <a href="https://meta.wikimedia.org/wiki/InternetArchiveBot" {...outside}>
                    {c.rescue} ↗
                  </a>
                </p>
              )}
              {entry.missing_title && (
                <p>
                  {c.suggestion} · {c.missing}
                </p>
              )}
              {entry.unchecked && (
                <p>
                  {c.unknown} · {c.unresolved}
                </p>
              )}
              {entry.duplicate && (
                <p>
                  {c.duplicate} · #{entry.duplicate} · {c.reusedHint}
                </p>
              )}
              {first !== -1 && (
                <p>
                  {c.same} · #{first + 1} · <Citation entry={rows[first]} c={c} /> {c.bibliography}
                </p>
              )}
              <details>
                <summary>{v.t.evidence}</summary>
                <a href={revisionUrl(r.revision)} {...outside}>
                  {v.t.revision} {r.revision} ↗
                </a>
                {source.isbn && (
                  <>
                    {' '}
                    ·{' '}
                    <a href={wikiUrl('Special:BookSources/' + source.isbn)} {...outside}>
                      {c.find} · ISBN ↗
                    </a>
                  </>
                )}
                {source.doi && (
                  <>
                    {' '}
                    ·{' '}
                    <a
                      href={
                        'https://search.crossref.org/?' + new URLSearchParams({ q: source.doi })
                      }
                      {...outside}
                    >
                      {c.find} · DOI ↗
                    </a>
                  </>
                )}
                <p>{c.warning}</p>
              </details>
            </div>
          </article>
        )
      })}
    </section>
  )
}

function Pairs({ c, r, other }: View & { other: Report }) {
  const rows = other.references.filter((x) => !x.unchecked && (identifier(x) || x.title))
  const pairs = rows.filter((x) => shared(x, r.references) >= 0)
  return (
    <>
      <h3>
        {c.shared} · {pairs.length}
      </h3>
      {pairs.length > 0 && <p>{c.bibliography}</p>}
      {pairs.map((entry, i) => (
        <div className="pair" key={i}>
          <div>
            {r.project} · {r.title} #{shared(entry, r.references) + 1} ·{' '}
            <Citation entry={r.references[shared(entry, r.references)]} c={c} />
          </div>
          <div>
            {other.project} · {other.title} #{other.references.indexOf(entry) + 1} ·{' '}
            <Citation entry={entry} c={c} />
          </div>
        </div>
      ))}
      <h3>
        {c.leads} · {other.title}
      </h3>
      <p>{c.warning}</p>
      {!rows.length && <p>{c.empty}</p>}
      {rows.slice(0, 10).map((entry, i) => (
        <div className="lead-ref" key={i}>
          #{other.references.indexOf(entry) + 1} · <Citation entry={entry} c={c} />
        </div>
      ))}
    </>
  )
}
function Compare(v: View) {
  const { r, c, lang } = v
  const [edition, set] = useState<Edition>()
  const state = useEvidence<Comparison>(
    edition && r.item ? '/compare?' + new URLSearchParams({ edition, item: r.item }) : '',
    (data) => !!edition && matches(r, data, edition),
  )
  const data = state.data
  return (
    <section>
      <h2>{c.compare}</h2>
      <p>{c.compareNote}</p>
      {!r.item ? (
        <p>{c.noItem}</p>
      ) : (
        <>
          <a href={itemUrl + r.item} {...outside}>
            {c.wikidata} · {r.item} ↗
          </a>
          <div className="ref-filters">
            {(['enwiki', 'dewiki'] as const).map((id) => (
              <button key={id} aria-pressed={edition === id} onClick={() => set(id)}>
                {c[id]}
              </button>
            ))}
          </div>
          {edition &&
            (data ? (
              <>
                <p>
                  <a
                    href={'https://www.wikidata.org/w/index.php?oldid=' + data.revision}
                    {...outside}
                  >
                    {c.wikidata} · {data.revision} ↗
                  </a>{' '}
                  · {timestamp(data.fetched_at, lang)}
                </p>
                {data.other ? (
                  <>
                    <div className="pair editions">
                      {[r, data.other].map((a) => (
                        <div key={a.project}>
                          <h3>{a.title}</h3>
                          <Credit {...v} r={a} />
                          <p>
                            {c.sections} · {a.section_count} / {c.refs} · {a.ref_count}
                          </p>
                          <Outline r={a} c={c} other={a === r ? data.other! : r} />
                          <details>
                            <summary>
                              {c.images} · {a.images.length}
                              {a.clipped.includes('images') && '+'}
                            </summary>
                            {a.images.map((name) => (
                              <p key={name}>{name}</p>
                            ))}
                          </details>
                        </div>
                      ))}
                    </div>
                    <p>
                      {c.outline} {c.scope}
                    </p>
                    <Pairs {...v} other={data.other} />
                  </>
                ) : (
                  <p>{data.sitelink ? data.sitelink + ' · ' + c.unknown : c.noLink}</p>
                )}
                <h3>
                  <a {...outside} href={itemUrl + r.item + '#P18'}>
                    {c.wikidata} · P18 ↗
                  </a>
                </h3>
                {data.images_at && (
                  <p>
                    {v.t.batch} ≤ 5 · {timestamp(data.images_at, lang)}
                  </p>
                )}
                <p>{c.rights}</p>
                {data.images === null
                  ? c.unknown
                  : !data.images.length
                    ? c.empty
                    : data.images.map((image) => <div key={image}>{image}</div>)}
                {data.commons && (
                  <a
                    href={
                      'https://commons.wikimedia.org/w/index.php?' +
                      new URLSearchParams({ title: data.commons })
                    }
                    {...outside}
                  >
                    {data.commons} ↗
                  </a>
                )}
              </>
            ) : (
              <Wait {...v} state={state} />
            ))}
        </>
      )}
    </section>
  )
}
