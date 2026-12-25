import { useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Bookmark,
  ChevronRight,
  ChevronLeft,
  Compass,
  ExternalLink,
  FolderTree,
  Info,
  Link2Off,
  LoaderCircle,
  Quote,
  Radar,
  RefreshCw,
  TextAlignStart,
  Unplug,
  Waypoints,
} from 'lucide-react'
import {
  type Discovery,
  type Article,
  type Evidence,
  articleUrl,
  revisionUrl,
  wikiUrl,
  timestamp,
  photoUrl,
} from './data'
import { type Copy, type Language } from './i18n'
import {
  healthLink,
  atlasLink,
  discoveryLink,
  feed,
  queryString,
  tasks,
  type Task,
  type Scope,
  type Selection,
} from './routes'
import { Search } from './Search'
import { Button } from './ui/button'
import { useDiscovery, useExpired } from './useDiscovery'

const icons = {
  citations: BookOpen,
  inline: Quote,
  cleanup: TextAlignStart,
  orphan: Unplug,
  uncategorized: FolderTree,
  red: Link2Off,
}
const guides: Record<Task, string> = {
  citations: 'Vikipedi:Güvenilir kaynaklar',
  inline: 'Vikipedi:Kaynak gösterme',
  orphan: 'Vikipedi:Öksüz',
  uncategorized: 'Yardım:Kategori',
  cleanup: 'Vikipedi:Biçem el kitabı',
  red: 'Vikipedi:Kayda değerlik',
}
const external = { target: '_blank', rel: 'noreferrer' }

type Props = {
  t: Copy
  lang: Language
  open: (title: string) => void
  bookmarks: Set<number>
  toggle: (page: Article) => void
  selection: Selection
  home: boolean
}

function TaskMenu({ t, selection, home }: Props) {
  return (
    <section className="task-menu paper">
      <h2>{t.areas}</h2>
      {tasks.map((kind) => {
        const Icon = icons[kind]
        const current = !home && selection.kind === kind
        const keepScope = kind !== 'red' && kind !== 'uncategorized' && selection.scope !== 'all'
        const link = current
          ? selection
          : keepScope
            ? feed(kind, selection.q, selection.scope)
            : feed(kind)
        return (
          <a key={kind} href={discoveryLink(link)} aria-current={current ? 'page' : undefined}>
            <span className={'task-icon ' + kind}>
              <Icon size={20} />
            </span>
            <div>
              <strong>{t[kind]}</strong>
              <small>{t[`${kind}Hint`]}</small>
            </div>
            <ChevronRight size={16} />
          </a>
        )
      })}
    </section>
  )
}

function Filters({ t, selection: s }: Props) {
  const [scope, setScope] = useState<Scope>(
    s.kind === 'red' ? 'all' : s.scope === 'all' ? 'topic' : s.scope,
  )
  const [q, setQ] = useState(s.q)
  if (s.kind === 'uncategorized') return null
  const red = s.kind === 'red'
  const label = red ? t.sourcePage : t[scope]
  return (
    <div className="filter-wrap">
      <form
        className="query-form"
        onSubmit={(e) => {
          e.preventDefault()
          if (q.trim()) location.hash = discoveryLink(feed(s.kind, q.trim(), scope))
        }}
      >
        {red ? (
          <label htmlFor="term">{t.sourcePage}</label>
        ) : (
          <select
            value={scope}
            aria-label={t.scope}
            onChange={(e) => setScope(e.target.value as Scope)}
          >
            <option value="topic">{t.topic}</option>
            <option value="category">{t.category}</option>
          </select>
        )}
        <input
          id="term"
          autoComplete="off"
          maxLength={red ? 255 : 100}
          value={q}
          aria-label={label}
          required
          aria-describedby={red ? undefined : 'hint'}
          placeholder={red ? t.emptySearch : scope === 'topic' ? t.topicHint : t.categoryHint}
          onChange={(e) => setQ(e.target.value)}
        />
        <Button variant="default" disabled={!q.trim()}>
          {t.apply}
        </Button>
        {s.scope !== 'all' && <a href={discoveryLink(feed(s.kind))}>{t.reset}</a>}
      </form>
      {!red && <small id="hint">{scope === 'category' ? t.categoryNote : t.topicNote}</small>}
    </div>
  )
}

function recordUrl(data: Discovery, item: Evidence) {
  const params = new URLSearchParams({
    action: 'query',
    format: 'jsonfm',
    formatversion: '2',
    prop: 'info',
  })
  if (item.target) {
    params.set('titles', item.page.title + '|' + item.target)
    params.set('prop', 'info|links')
    params.set('pltitles', item.target)
  } else {
    params.set('pageids', String(item.page.id))
    if (data.kind === 'uncategorized') {
      params.set('prop', 'info|categories')
      params.set('clshow', '!hidden')
    } else {
      params.set('prop', 'info|templates')
      params.set('tltemplates', data.source)
      if (data.kind === 'orphan') {
        params.set('prop', 'info|templates|linkshere')
        params.set('lhnamespace', '0')
        params.set('lhshow', '!redirect')
      }
      if (data.scope === 'category') {
        params.set('prop', params.get('prop') + '|categories')
        params.set('clcategories', 'Kategori:' + data.q)
      }
    }
  }
  return 'https://tr.wikipedia.org/w/api.php?' + params
}

function Row({
  data,
  item,
  t,
  lang,
  bookmarks,
  toggle,
}: Props & { data: Discovery; item: Evidence }) {
  const { page, revision, target } = item
  const saved = bookmarks.has(page.id)
  const orphan = data.kind === 'orphan'
  const action = target ? t.checkTitle : orphan ? t.relatedPages : t.open
  const search = wikiUrl('Special:Search', {
    search: target ?? page.title,
    fulltext: '1',
    ns0: '1',
  })
  return (
    <article className="work-row">
      <div className="work-line">
        <div className="work-name">
          <h3 lang="tr">
            <a href={target ? search : articleUrl(page)} {...external}>
              {target ?? page.title}
            </a>
          </h3>
          {target && (
            <small>
              {t.sourcePage} · <bdi lang="tr">{page.title}</bdi>
            </small>
          )}
        </div>
        <div className="row-tools">
          <Button asChild size="icon" title={t.explore}>
            <a href={atlasLink(page.title)} aria-label={t.explore + ' · ' + page.title}>
              <Waypoints size={17} />
            </a>
          </Button>
          <Button asChild size="icon" title={t.health}>
            <a href={healthLink(page.title, page.id)} aria-label={t.health + ' · ' + page.title}>
              <BookOpen size={17} />
            </a>
          </Button>
          {!target && (
            <Button
              size="icon"
              title={saved ? t.unsave : t.save}
              aria-pressed={saved}
              aria-label={(saved ? t.unsave : t.save) + ' · ' + page.title}
              onClick={() => toggle(page)}
            >
              <Bookmark size={17} fill={saved ? 'currentColor' : 'none'} />
            </Button>
          )}
          <a className="handoff" href={target || orphan ? search : articleUrl(page)} {...external}>
            {action}
            <ArrowUpRight size={15} />
          </a>
        </div>
      </div>
      <details>
        <summary>
          <ChevronRight size={14} />
          {t.evidence} <span>·</span> {t.revision} {revision}
        </summary>
        <div className="proof">
          <p>{t[`${data.kind}Why`]}</p>
          <p>
            {t.fetched} · <time dateTime={data.fetched_at}>{timestamp(data.fetched_at, lang)}</time>
          </p>
          <div className="evidence-links">
            <a href={revisionUrl(revision)} {...external}>
              {page.title} · {revision}
            </a>
            <a href={recordUrl(data, item)} {...external}>
              {t.currentCheck}
            </a>
            {orphan && (
              <a
                href={wikiUrl('Special:WhatLinksHere/' + page.title, { namespace: '0' })}
                {...external}
              >
                {t.backlinks}
              </a>
            )}
            {!orphan && (
              <a
                href={'https://tr.wikipedia.org/w/index.php?curid=' + page.id + '&action=edit'}
                {...external}
              >
                {target ? t.editSource : t.edit}
              </a>
            )}
          </div>
        </div>
      </details>
    </article>
  )
}

function Results(props: Props) {
  const { t, selection: s, home, lang } = props
  const { data, error, loading, retry } = useDiscovery(s)
  const expired = useExpired(data?.fetched_at, 5)
  const next = data?.next_offset
  const items = home ? data?.items.slice(0, 4) : data?.items
  return (
    <section className="paper feed">
      <div className="feed-head">
        <div className="feed-title">
          <h2>{home ? t.preview : t[s.kind]}</h2>
          <Button
            size="icon"
            aria-label={t.refresh}
            title={t.refresh}
            onClick={retry}
            disabled={loading}
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </Button>
        </div>
        {!home && (
          <>
            <p>
              {t[`${s.kind}Hint`]}{' '}
              <a href={wikiUrl(guides[s.kind])} {...external}>
                {t.guidance} <ExternalLink size={12} />
              </a>
            </p>
            <Filters {...props} />
            {s.kind === 'red' && <strong className="caution">{t.redWarning}</strong>}
          </>
        )}
        {data && (
          <div className="provenance">
            <a href={wikiUrl(data.source)} {...external} lang="tr">
              {s.kind === 'uncategorized' ? 'Özel:KategorisizSayfalar' : data.source}
              <ExternalLink size={12} />
            </a>
            {data.scope === 'category' && (
              <a href={wikiUrl('Kategori:' + data.q)} {...external}>
                Kategori:{data.q}
              </a>
            )}
            {data.scope === 'topic' && (
              <a
                href={wikiUrl('Special:Search', {
                  search:
                    '"' + data.q + '" hastemplate:"' + data.source.slice('Şablon:'.length) + '"',
                })}
                {...external}
              >
                {t.topic} · <bdi>{data.q}</bdi>
              </a>
            )}
            <time dateTime={data.fetched_at} title={data.fetched_at}>
              {t.fetched} · {timestamp(data.fetched_at, lang)}
            </time>
          </div>
        )}
      </div>
      {loading && (
        <p role="status" className="feed-state">
          <LoaderCircle size={18} className="animate-spin" />
          {t.loading}
        </p>
      )}
      {error && (
        <div className="feed-state" role="alert">
          {error === 'invalid' ? t.badFilter : t[error]}{' '}
          <Button variant="outline" onClick={retry}>
            {t.retry}
          </Button>
        </div>
      )}
      {data && (
        <>
          {(expired || error) && (
            <p role="status" className="caution">
              {t.expired}
            </p>
          )}
          {data.partial && (
            <p className="caution" role="status">
              {t.incomplete}
            </p>
          )}
          {!items?.length && (
            <p className="feed-state" role="status">
              {t.noEvidence}
            </p>
          )}
          {items?.map((item) => (
            <Row key={item.target ?? item.page.id} {...props} data={data} item={item} />
          ))}
          <div className="feed-bottom">
            {home ? (
              <a href={discoveryLink()}>
                {t.allResults}
                <ArrowRight size={16} />
              </a>
            ) : (
              <>
                <small>
                  {t.batch} {1 + s.offset / 12} · {t.limit}
                </small>
                <div>
                  {s.offset > 0 && (
                    <Button asChild size="sm">
                      <a href={discoveryLink({ ...s, offset: s.offset - 12 })}>
                        <ChevronLeft size={15} />
                        {t.prev}
                      </a>
                    </Button>
                  )}
                  {next != null && (
                    <Button asChild size="sm">
                      <a href={discoveryLink({ ...s, offset: next })}>
                        {t.next}
                        <ChevronRight size={15} />
                      </a>
                    </Button>
                  )}
                </div>
              </>
            )}
          </div>
        </>
      )}
    </section>
  )
}

export function Workspace(props: Props) {
  const { t, home, lang, open, selection } = props
  return (
    <main className={'workspace ' + (home ? 'dashboard' : 'discovery')} tabIndex={-1}>
      <div className="desk">
        {home ? (
          <div className="panorama">
            <div className="hero-content">
              <div className="kicker">
                <BookOpen size={16} />
                {t.data}
              </div>
              <h1>{t.desk}</h1>
              <p>{t.mission}</p>
              <Search {...{ t, lang, open }} />
            </div>
            <div className="photo-tools">
              <a href={atlasLink()}>
                <Compass size={17} /> İstanbul · {t.explore} <ArrowRight size={15} />
              </a>
              <a
                href={photoUrl}
                aria-label={t.photo}
                title={t.photo + ' · CC BY 2.0'}
                {...external}
              >
                <Info size={16} />
              </a>
            </div>
          </div>
        ) : (
          <div className="desk-head">
            <div>
              <div className="section-source">{t.data}</div>
              <h1>{t.discover}</h1>
            </div>
            <Search {...{ t, lang, open }} />
          </div>
        )}
        <div className="columns">
          <TaskMenu {...props} />
          <div className="queue">
            <Results key={queryString(selection)} {...props} />
            {selection.kind !== 'red' && selection.kind !== 'uncategorized' && (
              <p className="disclaimer">
                <Info size={15} />
                {t.reviewNote}
              </p>
            )}
            {home && (
              <section className="shortcuts">
                <a href="#/network">
                  <Waypoints />
                  <div>
                    <strong>{t.network}</strong>
                    <small>{t.mapIntro}</small>
                  </div>
                  <ArrowRight />
                </a>
                <a href="#/radar">
                  <Radar />
                  <div>
                    <strong>{t.radar}</strong>
                    <small>{t.radarIntro}</small>
                  </div>
                  <ArrowRight />
                </a>
              </section>
            )}
          </div>
        </div>
      </div>
    </main>
  )
}
