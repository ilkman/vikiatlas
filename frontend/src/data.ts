import { DirectedGraph } from 'graphology'
import type { Copy, Language } from './i18n'
import type { Selection } from './routes'

export type Article = { id: number; title: string }
export type SearchData = {
  hits: Article[]
  next_offset: number | null
  fetched_at: string
  project: 'trwiki'
}
export type GraphData = {
  lead_ids?: number[] | null
  redirected_from?: string | null
  excluded_redirects?: number
  center: Article
  nodes: Article[]
  edges: [number, number][]
  extract: string
  revision: number
  fetched_at: string
  partial: boolean
  project: 'trwiki'
}
export type Evidence = { page: Article; revision: number; target: string | null }
export type Discovery = Omit<Selection, 'offset'> & {
  project: 'trwiki'
  fetched_at: string
  source: string
  partial: boolean
  items: Evidence[]
  next_offset: number | null
}
export const kinds = ['mutual', 'outgoing', 'incoming'] as const
export type Kind = (typeof kinds)[number]
export type Neighbor = Article & { kind: Kind; degree: number }
export const HOME = 'İstanbul'
const revision = import.meta.env.SOURCE_REVISION
export const repository =
  'https://github.com/ilkman/vikiatlas' + (revision ? '/tree/' + revision : '')
export const photoUrl = 'https://commons.wikimedia.org/wiki/File:Wv_Istanbul_banner.jpg'
export const articleUrl = (page: Article) => 'https://tr.wikipedia.org/?curid=' + page.id
export const timestamp = (iso: string, lang: Language) =>
  new Intl.DateTimeFormat(lang === 'tr' ? 'tr-TR' : 'en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(iso))

export const wikiUrl = (title: string, params: Record<string, string> = {}) =>
  'https://tr.wikipedia.org/w/index.php?' + new URLSearchParams({ title, ...params })
export const revisionUrl = (id: number) => 'https://tr.wikipedia.org/w/index.php?oldid=' + id
export function edgeUrl(from: Article, to: Article) {
  return (
    'https://tr.wikipedia.org/w/api.php?' +
    new URLSearchParams({
      action: 'query',
      prop: 'links',
      pageids: String(from.id),
      pltitles: to.title,
      plnamespace: '0',
      format: 'jsonfm',
    })
  )
}

export function readPreference(key: string) {
  try {
    return localStorage.getItem('va1.' + key)
  } catch {
    return null
  }
}

export function readBookmarks(): Article[] {
  try {
    const saved = JSON.parse(readPreference('saved') ?? '[]')
    return Array.isArray(saved) ? saved.filter(validArticle) : []
  } catch {
    return []
  }
}

function validArticle(page: Article) {
  return (
    page &&
    Number.isSafeInteger(page.id) &&
    page.id > 0 &&
    typeof page.title === 'string' &&
    page.title.length > 0 &&
    page.title.length <= 255
  )
}

export async function fetchData<T extends SearchData | GraphData | Discovery>(
  url: string,
  signal: AbortSignal,
): Promise<T> {
  const res = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(25000)]) })
  if (res.status === 422 && (await res.json()).error === 'large') throw new Error('large')
  if (!res.ok)
    throw new Error(
      ({ 404: 'missing', 422: 'invalid', 429: 'busy', 503: 'busy' } as Record<number, string>)[
        res.status
      ] ?? 'failed',
    )
  const result = (await res.json()) as T
  if (
    result.project !== 'trwiki' ||
    typeof result.fetched_at !== 'string' ||
    !Number.isFinite(Date.parse(result.fetched_at))
  )
    throw new Error()
  if (url.startsWith('/api/discover')) {
    const params = new URLSearchParams(url.split('?')[1])
    if (
      !('items' in result) ||
      result.kind !== params.get('kind') ||
      result.scope !== (params.get('scope') ?? 'all') ||
      typeof result.q !== 'string' ||
      typeof result.partial !== 'boolean' ||
      typeof result.source !== 'string' ||
      !result.source ||
      !Array.isArray(result.items) ||
      result.items.length > 12 ||
      !result.items.every(
        (i) =>
          validArticle(i.page) &&
          Number.isSafeInteger(i.revision) &&
          i.revision > 0 &&
          (result.kind === 'red'
            ? typeof i.target === 'string' &&
              i.target.length > 0 &&
              i.target.length <= 255 &&
              i.page.title === result.source
            : i.target === null),
      ) ||
      new Set(result.items.map((i) => i.target ?? i.page.id)).size !== result.items.length ||
      (result.next_offset !== null &&
        (result.next_offset !== Number(params.get('offset')) + 12 ||
          result.next_offset > 72 ||
          result.kind === 'red'))
    )
      throw new Error()
  } else if (url.startsWith('/api/search')) {
    if (
      !('hits' in result) ||
      !Array.isArray(result.hits) ||
      result.hits.length > 8 ||
      !result.hits.every(validArticle)
    )
      throw new Error()
    const next = result.next_offset
    if (next !== null && (!Number.isInteger(next) || next < 8 || next > 72 || next % 8 !== 0))
      throw new Error()
  } else {
    if (
      !('nodes' in result) ||
      !validArticle(result.center) ||
      !Array.isArray(result.nodes) ||
      !result.nodes.every(validArticle) ||
      !Array.isArray(result.edges) ||
      result.edges.length > 600 ||
      !result.edges.every((pair) => Array.isArray(pair) && pair.length === 2) ||
      typeof result.extract !== 'string' ||
      typeof result.partial !== 'boolean' ||
      (result.redirected_from != null && typeof result.redirected_from !== 'string') ||
      (result.excluded_redirects !== undefined &&
        (!Number.isInteger(result.excluded_redirects) ||
          result.excluded_redirects < 0 ||
          result.excluded_redirects > 24)) ||
      !Number.isSafeInteger(result.revision) ||
      result.revision < 1
    )
      throw new Error()
    const ids = new Set(result.nodes.map((n) => n.id))
    const pairs = new Set(result.edges.map(([a, b]) => a + ':' + b))
    if (
      (result.lead_ids != null &&
        (!Array.isArray(result.lead_ids) ||
          !result.lead_ids.every(
            (n) => Number.isSafeInteger(n) && pairs.has(result.center.id + ':' + n),
          ))) ||
      ids.size !== result.nodes.length ||
      ids.size > 25 ||
      !result.nodes.some((n) => n.id === result.center.id && n.title === result.center.title) ||
      pairs.size !== result.edges.length ||
      result.edges.some(([a, b]) => a === b || !ids.has(a) || !ids.has(b)) ||
      result.nodes.some(
        (n) =>
          n.id !== result.center.id &&
          !pairs.has(n.id + ':' + result.center.id) &&
          !pairs.has(result.center.id + ':' + n.id),
      )
    )
      throw new Error()
  }
  return result
}

export function failure(e: unknown): keyof Copy {
  return e instanceof Error &&
    (e.message === 'missing' ||
      e.message === 'busy' ||
      e.message === 'invalid' ||
      e.message === 'large')
    ? e.message
    : 'failed'
}

export function relation(graph: DirectedGraph, from: number, to: number): Kind {
  if (!graph.hasEdge(from, to)) return 'incoming'
  return graph.hasEdge(to, from) ? 'mutual' : 'outgoing'
}

export function model(data: GraphData) {
  const graph = new DirectedGraph({ allowSelfLoops: false })
  data.nodes.forEach((node) => graph.addNode(node.id, node))
  data.edges.forEach(([a, b]) => graph.addEdge(a, b))
  const neighbors: Neighbor[] = data.nodes
    .filter((n) => n.id !== data.center.id)
    .map((node) => ({
      ...node,
      degree: graph.degree(node.id),
      kind: relation(graph, data.center.id, node.id),
    }))
    .sort((a, b) => b.degree - a.degree || a.title.localeCompare(b.title, 'tr'))
  return { graph, neighbors }
}
