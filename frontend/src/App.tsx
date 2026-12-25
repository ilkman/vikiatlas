import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { Dialog } from 'radix-ui'
import { Menu } from './ui/Menu'
import { Health } from './Health'
import {
  Bookmark,
  BookOpen,
  Check,
  ChevronDown,
  CircleHelp,
  CodeXml,
  Compass,
  Globe2,
  History,
  House,
  List,
  LoaderCircle,
  Moon,
  NotebookPen,
  PanelRightOpen,
  Radar,
  RefreshCw,
  SlidersHorizontal,
  Sun,
  Waypoints,
  X,
} from 'lucide-react'
import {
  HOME,
  kinds,
  model,
  readBookmarks,
  readPreference,
  repository,
  timestamp,
  type Article,
  type Kind,
} from './data'
import { ConnectionList, Credit, Details } from './Details'
import { Graph } from './Graph'
import { type Language, translations } from './i18n'
import { useArticle } from './useArticle'
import { Search } from './Search'
import { Button } from './ui/button'
import { Workspace } from './Discovery'
import { RadarDesk } from './Radar'
import { initial } from './radarModel'
import { healthLink, atlasLink, discoveryLink, feed, useRoute } from './routes'
import { useExpired } from './useDiscovery'

type Modal = 'saved' | 'history' | 'help'
const Network = lazy(() =>
  import('./Network').catch(() => ({
    default: ({ t }: { t: typeof translations.tr }) => (
      <main tabIndex={-1}>
        <p role="alert">
          {t.failed} <a href={atlasLink()}>{t.explore}</a>
        </p>
      </main>
    ),
  })),
)
const narrowScreen = matchMedia('(max-width: 800px)')

export function App() {
  const [lang, setLang] = useState<Language>(() => (readPreference('lang') === 'en' ? 'en' : 'tr'))
  const [dark, setDark] = useState(() => readPreference('theme') === 'dark')
  const [modal, setModal] = useState<Modal>()
  const [saved, setSaved] = useState(readBookmarks)
  const [warning, setWarning] = useState(false)
  const route = useRoute()
  const [filters, setFilters] = useState(initial)
  const exploring = route.module === 'explore'
  const { state, loading, error, navigate, retry, history, clear } = useArticle(
    exploring ? route.title : undefined,
  )
  const t = translations[lang]
  const [list, setList] = useState(false)
  const [mobile, setMobile] = useState(narrowScreen.matches)
  const [expanded, setExpanded] = useState(narrowScreen.matches)
  useEffect(() => {
    function resize() {
      setMobile(narrowScreen.matches)
      setExpanded(narrowScreen.matches)
    }
    narrowScreen.addEventListener('change', resize)
    return () => narrowScreen.removeEventListener('change', resize)
  }, [])
  const [enabled, setEnabled] = useState<Kind[]>([...kinds])
  const [peers, setPeers] = useState(true)
  const [leadOnly, setLeadOnly] = useState(false)
  const [focus, setFocus] = useState<number | null>(null)
  const data = exploring ? state?.data : undefined
  const expired = useExpired(data?.fetched_at, 10) && !state?.snapshot
  const net = useMemo(() => data && model(data), [data])
  const nodes = useMemo(
    () =>
      net?.neighbors.filter(
        (n) =>
          enabled.includes(n.kind) &&
          (!leadOnly || !data?.lead_ids || data.lead_ids.includes(n.id)),
      ) ?? [],
    [net, enabled, leadOnly, data],
  )
  const ids = new Set([data?.center.id, ...nodes.map((node) => node.id)])
  const edges =
    data?.edges.filter(
      ([a, b]) =>
        ids.has(a) && ids.has(b) && (peers || a === data.center.id || b === data.center.id),
    ) ?? []
  const pages = modal === 'history' ? history : saved
  const bookmarks = new Set(saved.map((p) => p.id))
  function open(name: string) {
    setModal(undefined)
    setFocus(null)
    if (mobile) setExpanded(true)
    navigate(name)
  }
  function persist(key: string, value: string) {
    try {
      localStorage.setItem('va1.' + key, value)
    } catch {
      setWarning(true)
    }
  }
  function toggle(page: Article) {
    const next = bookmarks.has(page.id) ? saved.filter((p) => p.id !== page.id) : [page, ...saved]
    setSaved(next)
    persist('saved', JSON.stringify(next))
  }
  function filter(kind: Kind) {
    setFocus(null)
    setEnabled(enabled.includes(kind) ? enabled.filter((k) => k !== kind) : [...enabled, kind])
  }
  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.classList.toggle('dark', dark)
    document.title = (data ? data.center.title : t[route.module]) + ' · VikiAtlas'
  }, [lang, dark, data, t, route.module])
  useEffect(() => {
    setFocus(null)
    setModal(undefined)
    if (narrowScreen.matches) setExpanded(true)
    const main = document.querySelector('main')
    if (main) {
      main.scrollTop = 0
      main.focus({ preventScroll: true })
    }
  }, [route])

  const details = data && (
    <Details
      key={data.center.id}
      {...{
        t,
        data,
        nodes,
        open,
        saved: bookmarks.has(data.center.id),
        toggle: () => toggle(data.center),
        close: () => {
          setFocus(null)
          setExpanded(true)
        },
        focus,
        highlight: setFocus,
      }}
    />
  )
  return (
    <div className="app">
      <header>
        <a className="brand" href="#/" aria-label={'VikiAtlas · ' + t.home}>
          <img src="/mark.svg" alt="" />
          VikiAtlas
        </a>
        <nav>
          {(
            [
              ['home', House, '#/'],
              ['discover', NotebookPen, discoveryLink()],
              ['explore', Compass, atlasLink(state?.data.center.title)],
              [
                'health',
                BookOpen,
                route.module === 'health'
                  ? location.hash
                  : healthLink(data?.center.title, data?.center.id),
              ],
              ['network', Waypoints, '#/network'],
              ['radar', Radar, '#/radar'],
            ] as const
          ).map(([name, Icon, url]) => (
            <a
              key={name}
              href={url}
              className={route.module === name ? 'current' : ''}
              aria-current={route.module === name ? 'page' : undefined}
            >
              <Icon size={17} />
              {t[name]}
            </a>
          ))}
        </nav>
        <div className="utilities">
          <Button
            size="icon"
            title={t.saved}
            aria-label={t.saved}
            onClick={() => setModal('saved')}
          >
            <Bookmark />
          </Button>
          <Button
            size="icon"
            title={t.history}
            aria-label={t.history}
            onClick={() => setModal('history')}
          >
            <History />
          </Button>
          <Menu
            id="language"
            label={t.language}
            trigger={
              <Button
                popoverTarget="language"
                className="language"
                aria-label={t.language + ' · ' + (lang === 'tr' ? 'Türkçe' : 'English')}
              >
                <Globe2 size={17} />
                <span>{lang === 'tr' ? 'Türkçe' : 'English'}</span>
                <ChevronDown size={14} />
              </Button>
            }
          >
            {(['tr', 'en'] as const).map((code) => (
              <Button
                key={code}
                popoverTarget="language"
                popoverTargetAction="hide"
                aria-pressed={lang === code}
                onClick={() => {
                  setLang(code)
                  persist('lang', code)
                }}
              >
                {code === 'tr' ? 'Türkçe' : 'English'}
                {code === lang && <Check size={15} />}
              </Button>
            ))}
          </Menu>
          <i />
          <Button
            size="icon"
            title={dark ? t.light : t.dark}
            aria-label={dark ? t.light : t.dark}
            onClick={() => {
              setDark(!dark)
              persist('theme', !dark ? 'dark' : 'light')
            }}
          >
            {dark ? <Sun /> : <Moon />}
          </Button>
          <Button size="icon" title={t.help} aria-label={t.help} onClick={() => setModal('help')}>
            <CircleHelp />
          </Button>
        </div>
      </header>
      {route.module === 'health' ? (
        <Health
          t={t}
          lang={lang}
          key={JSON.stringify(route)}
          title={route.title}
          expected={route.expected}
        />
      ) : route.module === 'network' ? (
        <Suspense
          fallback={
            <main tabIndex={-1}>
              <p role="status">{t.loading}</p>
            </main>
          }
        >
          <Network
            t={t}
            lang={lang}
            params={route.params}
            radar={(title) => setFilters({ ...initial, title })}
          />
        </Suspense>
      ) : route.module === 'radar' ? (
        <RadarDesk t={t} lang={lang} filters={filters} setFilters={setFilters} />
      ) : !exploring ? (
        <Workspace
          {...{
            t,
            lang,
            open,
            toggle,
            bookmarks,
            home: route.module === 'home',
            selection: route.module === 'discover' ? route : feed('citations'),
          }}
        />
      ) : (
        <main className={expanded ? 'expanded' : ''} tabIndex={-1}>
          <section className="stage" aria-label={t.explore}>
            {(!data || mobile || expanded) && <h1 className="sr-only">{t.explore}</h1>}
            <div className="toolbar">
              <Search t={t} lang={lang} open={open} />
              <Menu
                id="filters"
                label={t.filters}
                trigger={
                  <Button
                    popoverTarget="filters"
                    className="filter floating"
                    aria-label={t.filter}
                    aria-pressed={enabled.length < 3 || !peers || (leadOnly && !!data?.lead_ids)}
                  >
                    <SlidersHorizontal size={17} />
                    <span>{t.filter}</span>
                  </Button>
                }
              >
                <strong>{t.filters}</strong>
                {kinds.map((k) => (
                  <label key={k}>
                    <input
                      type="checkbox"
                      checked={enabled.includes(k)}
                      onChange={() => filter(k)}
                    />
                    {t[k]}
                  </label>
                ))}
                <label>
                  <input type="checkbox" checked={peers} onChange={() => setPeers(!peers)} />
                  {t.peers}
                </label>
                {data?.lead_ids && (
                  <label>
                    <input
                      type="checkbox"
                      checked={leadOnly}
                      onChange={() => setLeadOnly(!leadOnly)}
                    />
                    {t.leadOnly}
                  </label>
                )}
                <Button
                  size="sm"
                  onClick={() => {
                    setEnabled([...kinds])
                    setPeers(true)
                    setLeadOnly(false)
                  }}
                >
                  {t.reset}
                </Button>
              </Menu>
              <div className="switch floating" role="group" aria-label={t.view}>
                <Button
                  size="sm"
                  aria-pressed={!list}
                  aria-label={t.graph}
                  onClick={() => setList(false)}
                >
                  <Waypoints size={17} />
                  <span>{t.graph}</span>
                </Button>
                <Button
                  size="sm"
                  aria-pressed={list}
                  aria-label={t.list}
                  onClick={() => setList(true)}
                >
                  <List size={17} />
                  <span>{t.list}</span>
                </Button>
              </div>
              {expanded && (
                <Button
                  className="floating panel-open"
                  size="icon"
                  aria-label={t.details}
                  title={t.details}
                  onClick={() => setExpanded(false)}
                >
                  <PanelRightOpen size={18} />
                </Button>
              )}
            </div>
            {data && net && (
              <>
                {list ? (
                  <ConnectionList {...{ t, data, open, nodes, graph: net.graph, peers }} />
                ) : (
                  <Graph
                    key={data.center.id}
                    {...{
                      t,
                      nodes,
                      allNodes: net.neighbors,
                      edges,
                      center: data.center,
                      onOpen: open,
                      expanded,
                      onExpand: () => setExpanded(!expanded),
                      focus,
                      onFocus: setFocus,
                    }}
                  />
                )}
                <div className="legend floating" aria-label={t.filters} role="group">
                  {kinds.map((k) => (
                    <button
                      className={k}
                      key={k}
                      onClick={() => filter(k)}
                      aria-pressed={enabled.includes(k)}
                    >
                      <i />
                      {t[k]}
                    </button>
                  ))}
                </div>
                {!list && !nodes.length && <div className="no-links floating">{t.none}</div>}
              </>
            )}
            {loading && (
              <div className="notice floating" role="status">
                <LoaderCircle size={16} className="animate-spin" />
                {t.loading}
              </div>
            )}
            {(error || warning) && (
              <div className="notice floating" role="alert">
                {warning ? t.storageError : error && t[error]}
                {error && (
                  <Button size="sm" onClick={retry}>
                    {t.retry}
                  </Button>
                )}
                {error && (
                  <Button size="sm" onClick={() => open(data?.center.title ?? HOME)}>
                    {data?.center.title ?? HOME}
                  </Button>
                )}
                {warning && (
                  <Button size="icon" aria-label={t.close} onClick={() => setWarning(false)}>
                    <X size={16} />
                  </Button>
                )}
              </div>
            )}
          </section>
          {data && mobile && (
            <Dialog.Root
              open={!expanded}
              onOpenChange={(v) => {
                setExpanded(!v)
                setFocus(null)
              }}
            >
              <Dialog.Trigger asChild>
                <button className="mobile-title floating">
                  {data.center.title}
                  <PanelRightOpen size={16} />
                </button>
              </Dialog.Trigger>
              <Dialog.Portal>
                <Dialog.Overlay className="overlay" />
                <Dialog.Content className="sheet" aria-describedby={undefined}>
                  <Dialog.Title className="sr-only">{t.details}</Dialog.Title>
                  {details}
                </Dialog.Content>
              </Dialog.Portal>
            </Dialog.Root>
          )}
          {!mobile && !expanded && details}
        </main>
      )}
      <footer>
        {!exploring && (
          <button className="status" onClick={() => setModal('help')}>
            {t.data} · {t.help}
          </button>
        )}
        {!exploring && warning && (
          <div className="notice floating" role="alert">
            {t.storageError}
            <Button aria-label={t.close} size="icon" onClick={() => setWarning(false)}>
              <X size={15} />
            </Button>
          </div>
        )}
        {data && (
          <>
            <button
              className={'status' + (data.partial ? ' partial' : '')}
              data-partial={t.partial}
              onClick={() => setModal('help')}
              title={state?.snapshot ? t.stale : expired ? t.expired : t.status}
            >
              <i className={state?.snapshot || expired ? 'archived' : ''} />
              <strong>{state?.snapshot ? t.captured : expired ? t.expired : t.data}</strong>
              <span>
                {data.partial ? t.partial : t.fetched} · {timestamp(data.fetched_at, lang)}
              </span>
            </button>
            <Button
              size="icon"
              className="refresh"
              title={t.refresh}
              aria-label={t.refresh}
              onClick={retry}
              disabled={loading}
            >
              <RefreshCw size={13} />
            </Button>
            <button
              className="totals"
              onClick={() => setModal('help')}
              title={state?.snapshot ? t.archiveMethod : t.method}
            >
              <span>{t.sample} · </span>
              {ids.size} {t.articles} <b>·</b> {edges.length} {t.links}
            </button>
          </>
        )}
        <a href={repository} target="_blank" rel="noreferrer">
          <CodeXml size={16} />
          {t.source}
        </a>
      </footer>
      <Dialog.Root
        open={!!modal}
        onOpenChange={(v) => {
          if (!v) setModal(undefined)
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="overlay" />
          <Dialog.Content className="dialog floating" aria-describedby={undefined}>
            <div className="flex items-center justify-between">
              <Dialog.Title>{modal && t[modal]}</Dialog.Title>
              <Dialog.Close asChild>
                <Button size="icon" aria-label={t.close}>
                  <X size={19} />
                </Button>
              </Dialog.Close>
            </div>
            {modal === 'help' ? (
              <>
                <h3>{t.how}</h3>
                <p>{t.intro}</p>
                <p>{t.meaning}</p>
                <p>{state?.snapshot && exploring ? t.archiveMethod : t.method}</p>
                <h3>{t.privacy}</h3>
                <p>
                  {t.policy} {t.browser}
                </p>
                <p>{t.discoveryHelp}</p>
                {data?.partial && (
                  <p>
                    {t.partial} · {t.uncertain}
                  </p>
                )}
                {data && (
                  <p>
                    {state?.snapshot ? t.stale : t.data} · {timestamp(data.fetched_at, lang)}
                    <br />
                    {t.excerpt} ·{' '}
                    <a
                      href={'https://tr.wikipedia.org/w/index.php?oldid=' + data.revision}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {t.authors} ({t.revision} {data.revision})
                    </a>{' '}
                    ·{' '}
                    <a
                      href="https://creativecommons.org/licenses/by-sa/4.0/"
                      target="_blank"
                      rel="noreferrer"
                    >
                      CC BY-SA 4.0
                    </a>
                  </p>
                )}
                <p>
                  <Credit t={t} />
                </p>
                <a href={repository} target="_blank" rel="noreferrer">
                  {t.source} · AGPL-3.0
                </a>
              </>
            ) : (
              <>
                {!pages.length && <p>{modal === 'history' ? t.emptyHistory : t.emptySaved}</p>}
                {pages.map((page) => (
                  <div key={page.id} className="saved-page">
                    <button onClick={() => open(page.title)}>{page.title}</button>
                    {modal === 'saved' && (
                      <Button
                        size="icon"
                        aria-label={t.remove + ' ' + page.title}
                        onClick={() => toggle(page)}
                      >
                        <X size={16} />
                      </Button>
                    )}
                  </div>
                ))}
                {modal === 'history' && !!history.length && (
                  <Button onClick={clear}>{t.clear}</Button>
                )}
              </>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  )
}
