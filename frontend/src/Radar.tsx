import { useEffect, useState, type ReactNode } from 'react'
import {
  ArrowUpRight,
  ChevronDown,
  FilePlus2,
  ListFilter,
  NotebookText,
  Pause,
  Play,
  Radar,
  RefreshCw,
  Repeat2,
  Search,
  ScrollText,
  Waypoints,
} from 'lucide-react'
import { revisionUrl, timestamp, wikiUrl } from './data'
import type { Copy, Language } from './i18n'
import { radarCopy, type RadarCopy } from './radarCopy'
import {
  eventKinds,
  inspect,
  namespaces,
  recordUrl,
  type Change,
  type Inspection,
} from './radarData'
import { initial, queues, select, type Filters, type Queue } from './radarModel'
import { healthLink, atlasLink } from './routes'
import { Button } from './ui/button'
import { useRadar } from './useRadar'

type Props = { t: Copy; lang: Language; filters: Filters; setFilters: (f: Filters) => void }
const icons = {
  everything: Radar,
  articles: NotebookText,
  newArticles: FilePlus2,
  repeated: Repeat2,
  logs: ScrollText,
}
const outside = { target: '_blank', rel: 'noreferrer' }
function Time({ value, lang, date = false }: { value: string; lang: Language; date?: boolean }) {
  const full = timestamp(value, lang)
  return (
    <time dateTime={value} title={full}>
      {date
        ? full
        : new Date(value).toLocaleTimeString(lang === 'tr' ? 'tr-TR' : 'en-GB', { hour12: false })}
    </time>
  )
}
function InspectionPanel({ row, lang, t }: { row: Change; lang: Language; t: Copy }) {
  const r = radarCopy[lang]
  const [detail, set] = useState<Inspection>()
  const [problem, fail] = useState<'unavailable' | 'timeout' | 'busy'>()
  const [version, renew] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    let timer: number
    set(undefined)
    fail(undefined)
    inspect(row, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return
        set(result)
        timer = window.setTimeout(() => {
          set(undefined)
          fail('timeout')
        }, 45000)
      })
      .catch((e) => {
        if (!controller.signal.aborted)
          fail([429, 503].includes(e?.status) ? 'busy' : 'unavailable')
      })
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [row.rcid, version])
  return (
    <div className="inspection">
      <div className="record-links">
        {row.parent && (
          <a href={revisionUrl(row.parent)} {...outside}>
            {r.previous} · {row.parent}{' '}
            {detail?.previous_at && <Time value={detail.previous_at} lang={lang} date />}
          </a>
        )}
        <a href={revisionUrl(row.revision!)} {...outside}>
          {r.current} · {row.revision} <Time value={row.timestamp} lang={lang} date />
        </a>
        <a href={wikiUrl(row.title, { action: 'history' })} {...outside}>
          {r.history} <ArrowUpRight size={14} />
        </a>
        {row.ns === 0 && !row.redirect && (
          <a href={healthLink(row.title, row.page ?? undefined)}>{t.health}</a>
        )}
        {row.ns === 0 && !row.redirect && (
          <a href={atlasLink(row.title)}>
            <Waypoints size={15} />
            {t.explore}
          </a>
        )}
      </div>
      {problem ? (
        <p role="status">
          {problem === 'busy' ? t.busy : r[problem]}{' '}
          <Button size="sm" variant="outline" onClick={() => renew((n) => n + 1)}>
            {r.recheck}
          </Button>
        </p>
      ) : !detail ? (
        <p role="status">{t.loading}</p>
      ) : (
        <>
          <p>
            <strong>{r.summary}</strong> · <bdi>{detail.comment || r.noSummary}</bdi>
          </p>
          {detail.added || detail.removed ? (
            <>
              <div className="excerpt-pair">
                {(
                  [
                    ['removed', '−'],
                    ['added', '+'],
                  ] as const
                ).map(([field, mark]) => (
                  <div key={field} className={field}>
                    <strong>
                      {mark} {r[field]}
                    </strong>
                    <pre dir="auto" tabIndex={0}>
                      {detail[field] || '—'}
                    </pre>
                  </div>
                ))}
              </div>
              <small>{r.span}</small>
            </>
          ) : (
            row.parent && <p>{r.noPreview}</p>
          )}
          <div className="record-links credit">
            <a href={revisionUrl(row.revision!)} {...outside}>
              {t.authors}
            </a>{' '}
            ·{' '}
            <a href="https://creativecommons.org/licenses/by-sa/4.0/" {...outside}>
              CC BY-SA 4.0
            </a>{' '}
            · <Time value={detail.fetched_at} lang={lang} />
          </div>
        </>
      )}
    </div>
  )
}

function Choices({
  disabled,
  name,
  value,
  onChange,
  children,
}: {
  disabled?: boolean
  name: string
  value: string
  onChange: (value: string) => void
  children: ReactNode
}) {
  return (
    <select
      disabled={disabled}
      aria-label={name}
      title={name}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      {children}
    </select>
  )
}
function FiltersBar({
  filters: f,
  r,
  update,
  reset,
}: {
  filters: Filters
  r: RadarCopy
  update: (v: Partial<Filters>) => void
  reset: string
}) {
  return (
    <div className="radar-filters">
      <div>
        <label>
          <Search size={16} />
          <input
            aria-label={r.search}
            type="search"
            maxLength={255}
            placeholder={r.search}
            value={f.title}
            onChange={(e) => update({ title: e.target.value })}
          />
        </label>
        <Choices
          name={r.namespace}
          value={f.ns}
          onChange={(ns) =>
            update({ ns, queue: ns !== '0' && f.queue !== 'logs' ? 'everything' : f.queue })
          }
        >
          <option value="">{r.allNs}</option>
          {namespaces.map((n) => (
            <option key={n} value={n}>
              {r.names[n]}
            </option>
          ))}
        </Choices>
        <Choices
          name={r.kind}
          value={f.kind}
          onChange={(kind) => {
            const log = kind && !['edit', 'new'].includes(kind)
            const leave = log || f.queue === 'logs' || f.queue === 'newArticles'
            update({ kind, queue: leave ? 'everything' : f.queue, ...(log ? { minor: '' } : {}) })
          }}
        >
          <option value="">{r.allKinds}</option>
          {eventKinds.map((k) => (
            <option key={k} value={k}>
              {r.kinds[k]}
            </option>
          ))}
        </Choices>
      </div>
      <div>
        <Choices name={r.period} value={f.minutes} onChange={(minutes) => update({ minutes })}>
          {[5, 10, 15].map((m) => (
            <option key={m} value={m}>
              {m} {r.minutes}
            </option>
          ))}
        </Choices>
        <Choices name={r.flags} value={f.bot} onChange={(bot) => update({ bot })}>
          <option value="">{r.allFlags}</option>
          <option value="true">{r.bot}</option>
          <option value="false">{r.nonBot}</option>
        </Choices>
        <Choices
          disabled={f.queue === 'logs' || !['', 'edit', 'new'].includes(f.kind)}
          name={r.minorFilter}
          value={f.minor}
          onChange={(minor) => update({ minor })}
        >
          <option value="">{r.allMinor}</option>
          <option value="true">{r.minor}</option>
          <option value="false">{r.major}</option>
        </Choices>
        <Button size="sm" onClick={() => update(initial)}>
          <ListFilter size={15} />
          {reset}
        </Button>
      </div>
    </div>
  )
}

export function RadarDesk({ t, lang, filters: f, setFilters }: Props) {
  const r = radarCopy[lang]
  const board = useRadar()
  const { shown, latest, paused, stale, error, busy } = board
  const [limit, more] = useState(25)
  const [filtering, showFilters] = useState(false)
  const [open, expand] = useState<number>()
  const result = shown && select(shown, f)
  const rows = result?.rows ?? []
  const pending = (latest?.items.length ?? 0) - (shown?.items.length ?? 0)
  function update(patch: Partial<Filters>) {
    setFilters({ ...f, ...patch })
    more(25)
    expand(undefined)
  }
  function queue(q: Queue) {
    update({
      ...initial,
      queue: q,
      ns: q === 'everything' || q === 'logs' ? '' : '0',
      kind: q === 'newArticles' ? 'new' : '',
    })
  }
  useEffect(() => {
    if (board.hidden) expand(undefined)
  }, [board.hidden])
  return (
    <main className="workspace radar" tabIndex={-1}>
      <div className="desk">
        <div className="radar-head">
          <div>
            <h1>
              <Radar aria-hidden="true" /> {t.radar}
            </h1>
            <a href={wikiUrl('Special:RecentChanges')} {...outside}>
              {r.source} <ArrowUpRight size={14} />
            </a>
          </div>
          <div className="monitor">
            <span role="status" className={paused || stale || error ? 'idle' : ''}>
              <i />
              {paused
                ? r.paused
                : stale
                  ? r.stale
                  : error
                    ? r[error]
                    : latest
                      ? r.polling
                      : t.loading}
              {latest && (
                <>
                  {' '}
                  · {r.check} <Time value={latest.fetched_at} lang={lang} />
                </>
              )}
            </span>
            <Button variant="outline" onClick={board.toggle}>
              {paused ? <Play size={16} /> : <Pause size={16} />}
              {paused ? r.resume : r.pause}
            </Button>
            <Button
              size="icon"
              aria-label={t.refresh}
              title={t.refresh}
              disabled={paused || busy}
              onClick={board.refresh}
            >
              <RefreshCw size={17} className={busy ? 'animate-spin' : ''} />
            </Button>
          </div>
        </div>
        <div className="radar-grid">
          <div>
            <section className="radar-menu paper">
              <h2>{r.queues}</h2>
              {queues.map((q) => {
                const Icon = icons[q]
                return (
                  <button key={q} aria-pressed={q === f.queue} onClick={() => queue(q)}>
                    <Icon size={17} />
                    {r[q]}
                    <span>{result?.lists[q].length ?? '–'}</span>
                  </button>
                )
              })}
              <small>{r.description}</small>
            </section>
            <section className="radar-links">
              <h2>{r.review}</h2>
              {[
                ['Special:OldReviewedPages', r.pendingPages],
                ['Special:NewPages', r.newPages],
                ['Vikipedi:Sürüm kontrolü', r.guide],
              ].map(([title, label]) => (
                <a key={title} href={wikiUrl(title)} {...outside}>
                  {label}
                  <ArrowUpRight size={15} />
                </a>
              ))}
              <small>{r.note}</small>
            </section>
          </div>
          <section className="radar-list paper" aria-label={r.title}>
            <div className="radar-bar">
              <h2>{r[f.queue]}</h2>
              <Button
                className="mobile-filters"
                size="sm"
                variant="outline"
                aria-expanded={filtering}
                onClick={() => showFilters(!filtering)}
              >
                <ListFilter size={15} />
                {t.filter}
              </Button>
              {pending > 0 && (
                <Button
                  size="sm"
                  variant="default"
                  onClick={() => {
                    board.accept()
                    more(25)
                  }}
                >
                  <span aria-live="polite">
                    {pending} {r.incoming}
                  </span>
                </Button>
              )}
            </div>
            {f.queue === 'repeated' && <p className="radar-message">{r.repeatNote}</p>}
            <div className={filtering ? '' : 'fold-filters'}>
              <FiltersBar filters={f} r={r} update={update} reset={t.reset} />
            </div>
            {!filtering &&
              (f.title ||
                f.bot ||
                f.minor ||
                f.minutes !== '15' ||
                (f.kind && f.queue !== 'newArticles') ||
                (f.ns && ['logs', 'everything'].includes(f.queue))) && (
                <button className="mobile-reset" onClick={() => update(initial)}>
                  {t.filter} · {t.reset}
                </button>
              )}
            {board.gap && (
              <p role="status" className="radar-message">
                {r.gap} · <Time value={board.gap} lang={lang} /> –{' '}
                {board.until ? (
                  <>
                    <Time value={board.until} lang={lang} />{' '}
                    <Button size="sm" onClick={board.acknowledge}>
                      {r.dismiss}
                    </Button>
                  </>
                ) : (
                  '…'
                )}
              </p>
            )}
            {(shown?.partial || latest?.partial) && <p className="radar-message">{r.partial}</p>}
            {error && !paused && (
              <p className="radar-message" role="alert">
                {r[error]}{' '}
                <Button size="sm" onClick={board.refresh} disabled={busy}>
                  {t.retry}
                </Button>
              </p>
            )}
            {!shown || !result ? (
              <p className="radar-empty" role="status">
                {paused ? r.expired : error ? '' : t.loading}
              </p>
            ) : (
              <>
                <div className="radar-stats">
                  <div>
                    <strong>{r.sample}</strong> ·{' '}
                    <Time value={new Date(result.start).toISOString()} lang={lang} /> –{' '}
                    <Time value={shown.end} lang={lang} />
                    {pending > 0 && (
                      <>
                        {' '}
                        · {r.held} <Time value={shown.fetched_at} lang={lang} />
                      </>
                    )}
                    <p>
                      {rows.length} {r.matches} · {rows.filter((e) => e.kind === 'edit').length}{' '}
                      {r.edits} ·{' '}
                      {rows.filter((e) => e.kind === 'new' && e.ns === 0 && !e.redirect).length}{' '}
                      {r.creations} · {rows.filter((e) => e.bot).length} {r.byBot} ·{' '}
                      {rows.filter((e) => e.log).length} {r.logCount}
                    </p>
                  </div>
                  <Choices name={r.sort} value={f.order} onChange={(order) => update({ order })}>
                    <option value="newest">{r.newest}</option>
                    <option value="oldest">{r.oldest}</option>
                    <option value="title">{r.byTitle}</option>
                  </Choices>
                </div>
                {!rows.length && (
                  <p className="radar-empty" role="status">
                    {r.empty}
                  </p>
                )}
                <ol>
                  {rows.slice(0, limit).map((row) => {
                    const delta = (row.after ?? 0) - (row.before ?? 0)
                    const active = open === row.rcid
                    return (
                      <li key={row.rcid} className={active ? 'expanded-row' : ''}>
                        <div className="change-row">
                          <Time value={row.timestamp} lang={lang} />
                          <div className="change-page">
                            <strong>
                              <bdi>{row.title}</bdi>
                            </strong>
                            <div>
                              <span className={row.log ? 'log-type' : row.kind}>
                                {r.kinds[row.kind]}
                              </span>
                              {row.ns !== 0 && <> · {r.names[row.ns]}</>}
                              {row.redirect && <> · {r.redirect}</>}
                              {' · '}
                              {row.bot ? r.bot : r.nonBot}
                              {row.minor && <> · {r.minor}</>}
                            </div>
                          </div>
                          {row.log ? (
                            <small>#{row.log}</small>
                          ) : (
                            <span className={'delta ' + (delta < 0 ? 'minus' : 'plus')}>
                              {delta > 0 ? '+' : ''}
                              {delta.toLocaleString(lang)} {r.bytes}
                            </span>
                          )}
                          <a href={recordUrl(row)} {...outside}>
                            {row.log ? r.record : row.parent ? r.diff : r.first}
                            <ArrowUpRight size={15} />
                          </a>
                          {row.log ? (
                            <span />
                          ) : (
                            <Button
                              size="sm"
                              aria-expanded={active}
                              aria-label={r.details + ' · ' + row.title}
                              onClick={() => expand(active ? undefined : row.rcid)}
                            >
                              {r.details}
                              <ChevronDown size={16} />
                            </Button>
                          )}
                        </div>
                        {active && !board.hidden && <InspectionPanel row={row} t={t} lang={lang} />}
                      </li>
                    )
                  })}
                </ol>
                {limit < rows.length && (
                  <Button className="radar-more" variant="outline" onClick={() => more(limit + 25)}>
                    {r.showMore} · {limit} / {rows.length}
                  </Button>
                )}
              </>
            )}
          </section>
        </div>
      </div>
    </main>
  )
}
