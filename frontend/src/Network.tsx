import { useEffect, useRef, useState, type RefObject } from 'react'
import { Communities, Evidence, World } from './World'
import { type Camera, type Landmark } from './landscape'
import { worldCopy } from './worldCopy'
import { ArrowRight, ChevronRight, Layers, Search, Waypoints } from 'lucide-react'
import { kinds, repository, revisionUrl, timestamp, articleUrl, type Kind } from './data'
import type { Copy, Language } from './i18n'
import { feed, discoveryLink, healthLink, atlasLink } from './routes'
import {
  fetchNetwork,
  link,
  request,
  type Page,
  type RequestParams,
  type Result,
} from './networkData'
import { networkCopy } from './networkCopy'
import { NetworkMap, type Dot } from './NetworkMap'
import { useNetwork } from './useNetwork'
import { Button } from './ui/button'

type Props = { t: Copy; lang: Language; params: URLSearchParams; radar: (title: string) => void }
const arrow = { incoming: '←', outgoing: '→', mutual: '↔' }

function Lookup({
  label,
  button,
  version,
  from,
  q,
  locate,
}: {
  label: string
  button: string
  version?: string
  from?: number
  q?: string
  locate?: (id: number) => void
}) {
  const [term, type] = useState('')
  const [hits, show] = useState<Page[]>([])
  useEffect(() => {
    if (!version || !term.trim() || from) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      fetchNetwork(
        new URLSearchParams({ view: 'search', q: term.trim(), limit: '8', version }),
        controller.signal,
      )
        .then((result) => {
          if (!controller.signal.aborted)
            show(
              result.items?.filter((p, i, rows) => rows.findIndex((r) => r.id === p.id) === i) ??
                [],
            )
        })
        .catch(() => {
          /* The full search form still handles errors and retry. */
        })
    }, 300)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [term, version, from])
  function dismiss() {
    type('')
    show([])
  }
  return (
    <form
      className="network-search"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) dismiss()
      }}
      onKeyDown={(e) => {
        const input = e.currentTarget.querySelector('input')!
        if (e.key === 'Escape') {
          dismiss()
          input.focus()
        }
        if (hits.length && ['ArrowDown', 'ArrowUp'].includes(e.key)) {
          e.preventDefault()
          const links = Array.from(e.currentTarget.querySelectorAll('a'))
          const i = links.findIndex((a) => a === e.target)
          if (e.key === 'ArrowDown') links[(i + 1) % links.length].focus()
          else if (i === 0) input.focus()
          else links[i < 0 ? links.length - 1 : i - 1].focus()
        }
      }}
      onSubmit={(e) => {
        e.preventDefault()
        const term = String(new FormData(e.currentTarget).get('q')).trim()
        if (term) location.hash = link({ view: 'search', q: term, version, id: from })
      }}
    >
      <Search size={17} />
      <input
        aria-label={label}
        placeholder={label}
        name="q"
        autoComplete="off"
        onChange={(e) => {
          show([])
          type(e.target.value)
        }}
        defaultValue={q}
        required
        maxLength={255}
      />
      <Button size="sm" variant="default">
        {button}
      </Button>
      {!!hits.length && (
        <div className="net-hits floating">
          {hits.map((p) => (
            <a
              key={p.id}
              href={link({ view: 'article', id: p.id, version })}
              onClick={() => {
                locate?.(p.id)
                dismiss()
              }}
            >
              <strong lang="tr">{p.title}</strong>
              {p.matched !== p.title && <small>{p.matched}</small>}
              <ArrowRight size={15} />
            </a>
          ))}
        </div>
      )}
    </form>
  )
}

export default function Network(props: Props) {
  const { lang, t, params } = props
  const { data, error, retry } = useNetwork(params)
  const c = networkCopy[lang]
  const memory = useRef<Record<string, Camera>>({})
  const [articleMode, setArticleMode] = useState<string>()
  const [overviewMode, setOverviewMode] = useState<string>()
  const [visit, revisit] = useState(0)
  function locate(id: number) {
    // Explicit search should recenter even after panning away on an earlier visit.
    for (const address of Object.keys(memory.current)) {
      if (address.endsWith(':' + id)) delete memory.current[address]
    }
    setArticleMode(undefined)
    if (params.get('view') === 'article' && params.get('id') === String(id)) revisit((n) => n + 1)
  }
  const overview = !params.has('view') || params.get('view') === 'overview'
  const message =
    error === 'offline' || error === 'replaced'
      ? c[error]
      : error === 'missing'
        ? c.unknown
        : error === 'busy' || error === 'invalid'
          ? t[error]
          : c.failed
  return (
    <main className="workspace network" tabIndex={-1}>
      <div className="desk">
        <div className="net-head">
          <div>
            <div className="net-origin">
              <Layers size={15} />
              {c.source}
            </div>
            <h1>
              <a href="#/network">{t.network}</a>
            </h1>
          </div>
          <Lookup
            key={params.toString()}
            label={c.search}
            locate={locate}
            button={c.find}
            version={data?.meta.version}
            q={params.has('id') ? '' : params.get('q') || ''}
          />
        </div>
        {error ? (
          <section className="net-card net-error">
            <h2 role="alert">{message}</h2>
            <a href="#/network">{c.overview}</a> · <a href={atlasLink()}>{t.explore}</a> ·{' '}
            <a
              href={
                repository.replace('/tree/', '/blob/') +
                (repository.includes('/tree/') ? '' : '/blob/main') +
                '/docs/NETWORK.md'
              }
              target="_blank"
              rel="noreferrer"
            >
              {c.setup}
            </a>
            <Button onClick={retry}>{t.retry}</Button>
          </section>
        ) : !data ? (
          <p role="status" className="feed-state">
            <Layers size={18} />
            {t.loading}
          </p>
        ) : (
          <Desk
            key={visit + ':' + params.toString()}
            locate={locate}
            {...props}
            data={data}
            memory={memory}
            preference={overview ? overviewMode : articleMode}
            setMode={overview ? setOverviewMode : setArticleMode}
          />
        )}
      </div>
    </main>
  )
}

function Desk({
  lang,
  t,
  params,
  data,
  radar,
  memory,
  preference,
  locate,
  setMode,
}: Props & {
  data: Result
  memory: RefObject<Record<string, Camera>>
  preference?: string
  locate: (id: number) => void
  setMode: (s?: string) => void
}) {
  const c = networkCopy[lang]
  const { meta, center, items = [], categories = [], status, target } = data
  const { groups, matrix, version } = meta
  const [index, choose] = useState(() =>
    Math.max(
      0,
      groups.findIndex((g) => g.title === 'İstanbul'),
    ),
  )
  const fmt = (n: number) => n.toLocaleString(lang === 'tr' ? 'tr-TR' : 'en-GB')
  const view = params.get('view') || 'overview'
  const id = Number(params.get('id'))
  const overview = view === 'overview'
  const group = view === 'group' || view === 'sparse'
  const article = view === 'article'
  const path = view === 'path'
  const w = worldCopy[lang]
  const layout = data.layout
  const mode =
    path && layout
      ? 'map'
      : (preference ??
        (layout ? 'map' : matchMedia('(max-width: 620px)').matches ? 'list' : 'graph'))
  const [selected, select] = useState<Landmark>()
  const [preview, highlight] = useState<number>()
  const [collapsed, collapse] = useState(false)
  const list = mode === 'list'
  const world = mode === 'map' && layout && (overview || article || (path && status === 'found'))
  const context = layout && center && layout.groups[layout.places[center.id].zone]
  const seeking = view === 'search' && !!id
  const direction = params.get('direction') || 'all'
  const limit = Number(params.get('limit') || 24)
  const focus = groups[index]
  const name = (key: number) => groups.find((g) => g.id === key)?.title || c.other
  const url = (values: RequestParams) => link({ ...values, version })
  const open = (id: number) => url({ view: 'article', id, limit })
  const region = (id: number) => url({ view: 'group', id })
  const heading = overview
    ? c.flow
    : group
      ? name(id)
      : article
        ? center?.title
        : path
          ? c.path
          : view === 'category'
            ? c.member + ' · ' + data.label
            : (seeking ? c.choose : c.search) + ' · ' + params.get('q')
  const dots: Dot[] = overview
    ? groups.flatMap((g, i) =>
        i === index
          ? []
          : [
              {
                title: name(g.id),
                id: g.id,
                note: '→ ' + fmt(matrix[index][i]),
                href: region(g.id),
                kind: 'outgoing' as Kind,
                weight: matrix[index][i],
              },
            ],
      )
    : items.map((p) => ({
        title: p.title,
        id: p.id,
        href: open(p.id),
        kind: p.kind || 'outgoing',
        note: p.kind
          ? arrow[p.kind] + ' ' + t[p.kind] + (p.inVia || p.outVia ? ' · ' + c.via : '')
          : '',
        resolved: !!(p.inVia || p.outVia),
      }))
  function change(k: string, v: string) {
    const next = request(params)
    next.set(k, v)
    next.set('version', version)
    if (k !== 'after') next.delete('after')
    location.hash = '#/network?' + next
  }
  const versionDate = meta.date.slice(0, 4) + '-' + meta.date.slice(4, 6) + '-' + meta.date.slice(6)
  const proof = (
    <details className="net-proof">
      <summary>{c.scope}</summary>
      <p>
        {c.source} · {fmt(meta.articles)} {t.articles} · {fmt(meta.links)} {c.links}
      </p>
      <p>
        {c.caveat} {c.method}
      </p>
      <p>
        {groups
          .filter((g) => g.title)
          .map((g) => g.title)
          .join(' → ')}
      </p>
      <p>
        {c.unmatched} · {fmt(meta.counts.unmatched || 0)}
      </p>
      <p>
        {c.revision} · {version.slice(0, 12)} · {timestamp(meta.acquired, lang)}
      </p>
      <a
        target="_blank"
        rel="noreferrer"
        href={'https://dumps.wikimedia.org/trwiki/' + meta.date + '/'}
      >
        {c.source}
      </a>{' '}
      ·{' '}
      <a target="_blank" rel="noreferrer" href="/THIRD_PARTY.md">
        {t.authors}
      </a>
    </details>
  )
  const searchResults =
    view === 'search' ? items.filter((p, i) => items.findIndex((v) => v.id === p.id) === i) : items
  const table = (
    <div className="net-rows">
      {overview
        ? dots.map((dot) => (
            <a key={dot.id} href={dot.href}>
              <strong>{dot.title}</strong>
              <span>{dot.note}</span>
              <ChevronRight size={16} />
            </a>
          ))
        : searchResults.map((p, i) => (
            <a
              key={p.id + ':' + i}
              onClick={() => {
                if (view === 'search' && !seeking) locate(p.id)
              }}
              href={seeking ? url({ view: 'path', id, target: p.id }) : open(p.id)}
            >
              <div>
                <strong lang="tr">{p.title}</strong>
                {p.matched && items.some((row) => row.id === p.id && row.matched !== p.title) && (
                  <small>
                    {t.via} ·{' '}
                    {items
                      .filter((row) => row.id === p.id && row.matched !== p.title)
                      .map((row) => row.matched)
                      .join(', ')}
                  </small>
                )}
                {p.outVia && (
                  <small>
                    → {c.through} {p.outVia}
                  </small>
                )}
                {p.inVia && (
                  <small>
                    {path ? '→' : '←'} {c.through} {p.inVia}
                  </small>
                )}
              </div>
              <span>
                {p.kind
                  ? arrow[p.kind] + ' ' + t[p.kind]
                  : path
                    ? i + 1
                    : t.incoming + ' ' + fmt(p.incoming)}
              </span>
              <ChevronRight size={16} />
            </a>
          ))}
    </div>
  )
  return (
    <>
      <div className="net-strip">
        <strong>
          <time dateTime={versionDate}>
            {c.archive} · {versionDate}
          </time>
        </strong>
        <span>
          {fmt(meta.articles)} {t.articles}
        </span>
        <span>
          {fmt(meta.links)} {c.links}
        </span>
        {!overview && <a href="#/network">↑ {c.overview}</a>}
      </div>
      <div className={world ? 'net-grid mapped' + (collapsed ? ' wide' : '') : 'net-grid'}>
        <section className="net-card net-stage">
          <div className="net-tools">
            <h2 className={world && overview ? 'whole' : undefined}>
              {world && overview ? w.overview : heading}
            </h2>
            {world && (
              <Button
                className="panel-toggle"
                size="sm"
                aria-controls="net-detail"
                aria-expanded={!collapsed}
                onClick={() => collapse(!collapsed)}
              >
                {w.panel} {collapsed ? '‹' : '›'}
              </Button>
            )}
            {(overview || article) && (
              <div className="net-switch">
                {layout && (
                  <Button size="sm" aria-pressed={mode === 'map'} onClick={() => setMode('map')}>
                    {w.map}
                  </Button>
                )}
                <Button size="sm" aria-pressed={mode === 'graph'} onClick={() => setMode('graph')}>
                  {layout ? (article ? w.neighborhood + ' · ' + items.length : w.anchors) : t.graph}
                </Button>
                <Button size="sm" aria-pressed={list} onClick={() => setMode('list')}>
                  {layout && overview ? w.anchorList : t.list}
                </Button>
              </div>
            )}
          </div>
          {article && (
            <div className="net-options" role="group" aria-label={c.direction}>
              {(['all', ...kinds] as const).map((k) => (
                <Button
                  size="sm"
                  aria-pressed={direction === k}
                  key={k}
                  onClick={() => change('direction', k)}
                >
                  {k === 'all' ? '' : arrow[k]} {k === 'incoming' || k === 'outgoing' ? c[k] : t[k]}
                </Button>
              ))}
              <select
                aria-label={c.density}
                value={limit}
                onChange={(e) => change('limit', e.target.value)}
              >
                {[12, 24, 48].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </div>
          )}
          {overview && !world && (
            <div className="net-options">
              {c.active}
              <select
                aria-label={c.active}
                value={index}
                onChange={(e) => choose(Number(e.target.value))}
              >
                {groups.map((g, i) => (
                  <option value={i} key={g.id}>
                    {name(g.id)}
                  </option>
                ))}
              </select>
              <a href={region(focus.id)}>{c.inspect} →</a>
            </div>
          )}
          {group && (
            <div className="net-caption">
              <div className="net-options">
                <Button
                  variant="outline"
                  size="sm"
                  aria-pressed={view === 'sparse'}
                  onClick={() => change('view', view === 'sparse' ? 'group' : 'sparse')}
                >
                  {c.sparse}
                </Button>
                {c.order} ·{' '}
                {!!id && (
                  <a href={open(id)}>
                    {c.open} → {name(id)}
                  </a>
                )}
              </div>
              {view === 'sparse' && (
                <small>
                  {c.sparseNote} <a href={discoveryLink(feed('orphan'))}>{t.orphan} ↗</a>
                </small>
              )}
            </div>
          )}
          {path && status && (
            <div className="net-path">
              <p role="status">{c[status]}</p>
              {c.from} · <a href={open(id)}>{center?.title}</a> · {c.to} ·{' '}
              <a href={open(target!.id)}>{target?.title}</a>
              {status === 'found' && (
                <div>
                  {items.map((p, i) => (
                    <div key={p.id}>
                      {i > 0 && <ArrowRight size={16} />}
                      <a href={open(p.id)}>{p.title}</a>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          {article && (
            <button
              className="net-skip"
              onClick={() => document.getElementById('net-detail')?.focus()}
            >
              {c.options} ↓
            </button>
          )}
          {world && layout && (
            <World
              date={versionDate}
              {...{ t, lang, layout, center, path, memory, preview }}
              neighbors={items}
              focus={selected}
              choose={(g) => {
                select(g)
                if (g) collapse(false)
              }}
            />
          )}
          {world && !path ? null : (overview || article) && !list ? (
            <NetworkMap
              key={index}
              dots={dots}
              t={t}
              title={overview ? name(focus.id) : center!.title}
              overview={overview}
              note={overview ? fmt(focus.size) : String(items.length)}
            />
          ) : (
            table
          )}
          {!overview && !items.length && !path && <p className="net-caption">{c.empty}</p>}
          {data.clipped && <p className="net-caption">{c.clipped}</p>}
          <div className="net-bottom">
            <small>
              {world && !path
                ? w.bias
                : overview
                  ? c.guide
                  : article
                    ? list
                      ? c.direction
                      : c.drill
                    : path
                      ? c.budget
                      : group
                        ? c.method
                        : ''}
            </small>
            {data.next != null && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => change('after', String(data.next))}
              >
                {t.next} →
              </Button>
            )}
          </div>
        </section>
        <aside id="net-detail" tabIndex={-1}>
          {center ? (
            <div className="net-card net-detail">
              <div className="net-origin">
                <Waypoints size={16} /> trwiki · #{center.id}
              </div>
              <h2 lang="tr">{center.title}</h2>
              {layout && (
                <p>
                  {w.community} #{layout.places[center.id].zone + 1} · {w.external}{' '}
                  {fmt(layout.places[center.id].external)}
                </p>
              )}
              <div className="net-degrees">
                <div>
                  {t.incoming}
                  <strong>← {fmt(center.incoming)}</strong>
                </div>
                <div>
                  {t.outgoing}
                  <strong>→ {fmt(center.outgoing)}</strong>
                </div>
              </div>
              <p>
                {c.group} · <a href={region(center.hub)}>{name(center.hub)}</a>
              </p>
              <p>
                {c.unmatched} · {fmt(center.unmatched)}
              </p>
              <p>
                <a href={revisionUrl(center.revision)} target="_blank" rel="noreferrer">
                  {t.revision} {center.revision}
                </a>
                {center.item && (
                  <>
                    {' '}
                    ·{' '}
                    <a
                      target="_blank"
                      rel="noreferrer"
                      href={'https://www.wikidata.org/wiki/' + center.item}
                    >
                      {c.item} {center.item}
                    </a>
                  </>
                )}
              </p>
              <h3>{c.path}</h3>
              <Lookup from={center.id} version={version} label={c.target} button={c.find} />
              <h3>{c.current}</h3>
              <div className="net-actions">
                <a href={atlasLink(center.title)}>{t.explore}</a>
                <a href={discoveryLink(feed('red', center.title))}>{t.red}</a>
                <a href={healthLink(center.title, center.id)}>{t.health}</a>
                <a href="#/radar" onClick={() => radar(center.title)}>
                  {t.radar}
                </a>
                {/^[\p{L}\p{N} .,'’()\-]{1,100}$/u.test(center.title) && (
                  <a href={discoveryLink(feed('citations', center.title, 'topic'))}>{c.related}</a>
                )}
                <a href={articleUrl(center)} target="_blank" rel="noreferrer">
                  {t.open} ↗
                </a>
              </div>
              {categories.length > 0 && (
                <details>
                  <summary>{c.categories}</summary>
                  {categories.map((cat) => (
                    <a
                      className="net-category"
                      href={url({ view: 'category', id: cat.id })}
                      key={cat.id}
                    >
                      {cat.title}
                    </a>
                  ))}
                  {data.more_categories && <p>{c.more}</p>}
                </details>
              )}
              {context && (
                <details>
                  <summary>
                    {w.community} #{context.zone + 1} · {w.evidence}
                  </summary>
                  <p>{w.note}</p>
                  <Evidence g={context} lang={lang} version={version} />
                </details>
              )}
              <p>
                {c.check} {c.caveat}
              </p>
            </div>
          ) : world && layout ? (
            <Communities
              {...{ layout, lang }}
              focus={selected}
              choose={select}
              preview={highlight}
            />
          ) : (
            <div className="net-card net-groups">
              <h2>{c.groups}</h2>
              <small>
                {t.articles} · {c.archive}
              </small>
              {groups.map((g, i) => (
                <a
                  href={region(g.id)}
                  key={g.id}
                  aria-current={
                    (overview ? index === i : group && g.id === id) ? 'true' : undefined
                  }
                >
                  <span>{name(g.id)}</span>
                  <strong>{fmt(g.size)}</strong>
                  <i style={{ width: (100 * g.size) / meta.articles + '%' }} />
                </a>
              ))}
            </div>
          )}
          {proof}
        </aside>
      </div>
    </>
  )
}
