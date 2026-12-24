import { DirectedGraph } from 'graphology'
import type { Copy, Language } from './i18n'

export type Article = { id: number; title: string }
export type SearchData = {
  hits: Article[]
  next_offset: number | null
  fetched_at: string
  project: 'trwiki'
}
export type GraphData = {
  center: Article
  nodes: Article[]
  edges: [number, number][]
  extract: string
  revision: number
  fetched_at: string
  partial: boolean
  project: 'trwiki'
}
export const kinds = ['mutual', 'outgoing', 'incoming'] as const
export type Kind = (typeof kinds)[number]
export type Neighbor = Article & { kind: Kind; degree: number }
export const HOME = 'İstanbul'
export const repository = 'https://github.com/ilkman/vikiatlas'
export const photoUrl = 'https://commons.wikimedia.org/wiki/File:Wv_Istanbul_banner.jpg'
export const articleUrl = (page: Article) => 'https://tr.wikipedia.org/?curid=' + page.id
export const timestamp = (iso: string, lang: Language) =>
  new Intl.DateTimeFormat(lang === 'tr' ? 'tr-TR' : 'en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(iso))

export function hashTitle() {
  try {
    return decodeURIComponent(location.hash.slice(1)) || HOME
  } catch {
    return HOME
  }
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

export async function fetchData<T extends SearchData | GraphData>(
  url: string,
  signal: AbortSignal,
): Promise<T> {
  const res = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(25000)]) })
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
  if (url.startsWith('/api/search')) {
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
      !Number.isSafeInteger(result.revision) ||
      result.revision < 1
    )
      throw new Error()
    const ids = new Set(result.nodes.map((n) => n.id))
    const pairs = new Set(result.edges.map(([a, b]) => a + ':' + b))
    if (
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
    (e.message === 'missing' || e.message === 'busy' || e.message === 'invalid')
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
