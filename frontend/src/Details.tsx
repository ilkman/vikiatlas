import { useState } from 'react'
import {
  ArrowDownAZ,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Bookmark,
  Check,
  ChevronRight,
  ExternalLink,
  Info,
  Link2,
  X,
} from 'lucide-react'
import type { DirectedGraph } from 'graphology'
import {
  articleUrl,
  edgeUrl,
  photoUrl,
  relation,
  type GraphData,
  type Kind,
  type Neighbor,
  type Article,
} from './data'
import { healthLink, atlasLink, discoveryLink, feed } from './routes'
import type { Copy } from './i18n'
import { Button } from './ui/button'

function Direction({ kind, t }: { kind: Kind; t: Copy }) {
  const Icon = { outgoing: ArrowUpRight, incoming: ArrowDownLeft, mutual: ArrowLeftRight }[kind]
  return (
    <span className={'direction ' + kind} title={t[kind]}>
      <Icon size={16} />
      <span className="sr-only">{t[kind]}</span>
    </span>
  )
}

type Props = {
  t: Copy
  data: GraphData
  nodes: Neighbor[]
  open: (title: string) => void
}
function EdgeProof({ a, b, t, graph }: { a: Article; b: Article; t: Copy; graph: DirectedGraph }) {
  return (
    <div className="edge-check">
      {[
        [a, b],
        [b, a],
      ].map(
        ([from, to]) =>
          graph.hasEdge(from.id, to.id) && (
            <a
              key={from.id}
              target="_blank"
              rel="noreferrer"
              href={edgeUrl(from, to)}
              title={t.evidenceLink}
            >
              {from.title} → {to.title} <ExternalLink size={11} />
            </a>
          ),
      )}
    </div>
  )
}

export function ConnectionList({
  t,
  data,
  nodes,
  open,
  graph,
  peers,
}: Props & { graph: DirectedGraph; peers: boolean }) {
  const [expanded, setExpanded] = useState<Set<number>>(() => new Set())
  return (
    <section className="connection-list floating">
      <h2>
        {data.center.title} <span>{t.connections}</span>
      </h2>
      {data.partial && <p className="caution">{t.uncertain}</p>}
      {!nodes.length && <p>{t.none}</p>}
      {nodes.map((node) => (
        <div key={node.id} className="list-row">
          <Button onClick={() => open(node.title)}>
            <Direction kind={node.kind} t={t} />
            {node.title}
          </Button>
          <span>
            {t[node.kind]}
            {data.lead_ids?.includes(node.id) && <small className="block">{t.lead}</small>}
          </span>
          <details
            onToggle={(event) => {
              const show = event.currentTarget.open
              setExpanded((prev) => {
                const next = new Set(prev)
                if (show) next.add(node.id)
                else next.delete(node.id)
                return next
              })
            }}
          >
            <summary>
              {t.evidence}
              {peers &&
                ' · ' +
                  t.related +
                  ' (' +
                  nodes.filter((n) => graph.areNeighbors(n.id, node.id)).length +
                  ')'}
            </summary>
            {expanded.has(node.id) && <EdgeProof a={data.center} b={node} {...{ t, graph }} />}
            {expanded.has(node.id) &&
              peers &&
              nodes
                .filter((n) => graph.areNeighbors(n.id, node.id))
                .map((n) => (
                  <div key={n.id}>
                    <Button onClick={() => open(n.title)}>
                      <Direction kind={relation(graph, node.id, n.id)} t={t} />
                      {n.title}
                    </Button>
                    <EdgeProof a={node} b={n} {...{ t, graph }} />
                  </div>
                ))}
          </details>
        </div>
      ))}
    </section>
  )
}

export function Credit({ t }: { t: Copy }) {
  return (
    <>
      <a href={photoUrl} target="_blank" rel="noreferrer">
        {t.photo}
      </a>{' '}
      ·{' '}
      <a href="https://creativecommons.org/licenses/by/2.0/" target="_blank" rel="noreferrer">
        CC BY 2.0
      </a>
    </>
  )
}

export function Details({
  t,
  data,
  nodes,
  open,
  saved,
  toggle,
  close,
  highlight,
  focus,
}: Props & {
  saved: boolean
  toggle: () => void
  close: () => void
  highlight: (id: number | null) => void
  focus: number | null
}) {
  const [alpha, setAlpha] = useState(false)
  const [copied, setCopied] = useState(false)
  const [more, setMore] = useState(false)
  const [manual, setManual] = useState('')
  const page = data.center
  const sorted = alpha ? [...nodes].sort((a, b) => a.title.localeCompare(b.title, 'tr')) : nodes
  async function share() {
    const url = new URL(location.href)
    url.search = ''
    url.hash = atlasLink(page.title)
    try {
      await navigator.clipboard.writeText(url.href)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setManual(url.href)
    }
  }
  return (
    <aside aria-label={t.details} className="details floating">
      <div className="article">
        {page.id === 13855 && (
          <div className="photo">
            <img src="/istanbul.jpg" alt={t.photo} />
            <a
              href={photoUrl}
              target="_blank"
              rel="noreferrer"
              aria-label={t.photo}
              title={t.photo + ' · CC BY 2.0'}
            >
              <Info size={15} />
            </a>
          </div>
        )}
        <Button className="dismiss" size="icon" aria-label={t.close} onClick={close}>
          <X size={17} />
        </Button>
        <div className={'description' + (page.id !== 13855 ? ' no-photo' : '')}>
          <div className="heading">
            <h1 lang="tr">{page.title}</h1>
            <Button
              size="icon"
              title={saved ? t.unsave : t.save}
              aria-label={saved ? t.unsave : t.save}
              aria-pressed={saved}
              onClick={toggle}
            >
              <Bookmark size={19} fill={saved ? 'currentColor' : 'none'} />
            </Button>
            <Button size="icon" title={t.share} aria-label={t.share} onClick={share}>
              {copied ? <Check size={18} /> : <Link2 size={19} />}
            </Button>
          </div>
          {copied && (
            <span role="status" className="text-xs">
              {t.copied}
            </span>
          )}
          {manual && (
            <input
              readOnly
              aria-label={t.share}
              onFocus={(e) => e.target.select()}
              value={manual}
            />
          )}
          {data.redirected_from && (
            <p className="text-xs">
              {t.via} · {data.redirected_from}
            </p>
          )}
          {!!data.excluded_redirects && (
            <p className="text-xs">
              {t.skipped} · {data.excluded_redirects}
            </p>
          )}
          {data.partial && <p className="caution">{t.uncertain}</p>}
          {data.extract && (
            <button
              className="extract"
              onClick={() => setMore(!more)}
              aria-expanded={more}
              title={more ? t.less : t.more}
            >
              <span lang="tr" className={more ? '' : 'line-clamp-4'}>
                {data.extract}
              </span>
            </button>
          )}
          <a className="article-link" href={articleUrl(page)} target="_blank" rel="noreferrer">
            {t.open} <ExternalLink size={14} />
          </a>
          <a className="article-link" href={healthLink(page.title, page.id)}>
            {t.health} <ChevronRight size={14} />
          </a>
          <a className="article-link" href={discoveryLink(feed('red', page.title))}>
            {t.red} <ChevronRight size={14} />
          </a>
          <a className="article-link" href={'#/network?view=article&id=' + page.id}>
            {t.network} <ChevronRight size={14} />
          </a>
        </div>
      </div>
      <div className="links-head">
        <h2>{t.connections}</h2>
        <span>{nodes.length}</span>
        <Button
          className="ml-auto"
          size="icon"
          aria-label={alpha ? t.rank : t.sort}
          title={alpha ? t.rank : t.sort}
          aria-pressed={alpha}
          onClick={() => setAlpha(!alpha)}
        >
          <ArrowDownAZ size={18} />
        </Button>
      </div>
      <div className="links">
        {sorted.map((node) => (
          <button
            key={node.id}
            className={node.id === focus ? 'highlighted' : ''}
            onMouseEnter={() => highlight(node.id)}
            onMouseLeave={() => highlight(null)}
            onFocus={() => highlight(node.id)}
            onBlur={() => highlight(null)}
            onClick={() => open(node.title)}
          >
            <Direction t={t} kind={node.kind} />
            <span lang="tr">{node.title}</span>
            <ChevronRight size={16} />
          </button>
        ))}
        {!nodes.length && <p className="p-3 text-sm">{t.none}</p>}
        <div className="credits">
          {t.excerpt} ·{' '}
          <a
            href={'https://tr.wikipedia.org/w/index.php?oldid=' + data.revision}
            target="_blank"
            rel="noreferrer"
          >
            {t.authors}
          </a>{' '}
          ·{' '}
          <a
            href="https://creativecommons.org/licenses/by-sa/4.0/"
            target="_blank"
            rel="noreferrer"
          >
            CC BY-SA 4.0
          </a>
          {page.id === 13855 && (
            <div>
              <Credit t={t} />
            </div>
          )}
        </div>
      </div>
    </aside>
  )
}
