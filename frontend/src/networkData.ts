import type { Article, Kind } from './data'
import { validLayout, type Layout } from './landscape'
export type Page = Article & {
  revision: number
  item: string | null
  hub: number
  incoming: number
  outgoing: number
  unmatched: number
  matched?: string
  kind?: Kind
  outVia?: string | null
  inVia?: string | null
}
export type Group = { id: number; title: string | null; size: number }
export type Meta = {
  date: string
  project: 'trwiki'
  version: string
  acquired: string
  articles: number
  links: number
  groups: Group[]
  matrix: number[][]
  counts: { unmatched?: number }
}
export type Result = {
  meta: Meta
  layout?: Layout
  center?: Page
  target?: Page
  items?: Page[]
  next?: number | null
  status?: 'limited' | 'found' | 'disconnected'
  label?: string
  categories?: Article[]
  more_categories?: boolean
  clipped?: boolean
}
export type View = 'overview' | 'group' | 'sparse' | 'article' | 'path' | 'category' | 'search'
export type RequestParams = {
  view: View
  id?: number
  q?: string
  target?: number
  direction?: string
  after?: number
  limit?: number
  version?: string
}
export function link(values: RequestParams) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(values))
    if (value !== undefined) params.set(key, String(value))
  return '#/network?' + params
}
export function request(params: URLSearchParams) {
  const clean = new URLSearchParams()
  for (const key of ['view', 'id', 'q', 'target', 'direction', 'after', 'limit', 'version']) {
    const value = params.get(key)
    if (value !== null) clean.set(key, value)
  }
  return clean
}
export async function fetchNetwork(params: URLSearchParams, signal: AbortSignal): Promise<Result> {
  const response = await fetch('/api/network?' + request(params), {
    signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]),
  })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error)
  return validateNetwork(params, data)
}
const count = (n: number) => Number.isSafeInteger(n) && n >= 0
const text = (s: unknown) => typeof s === 'string' && s.length > 0 && s.length <= 255
function validPage(page: Page) {
  return (
    page &&
    count(page.id) &&
    page.id > 0 &&
    text(page.title) &&
    count(page.revision) &&
    page.revision > 0 &&
    count(page.incoming) &&
    count(page.outgoing) &&
    count(page.unmatched) &&
    count(page.hub) &&
    (!page.item || /^Q[1-9][0-9]*$/.test(page.item)) &&
    [page.matched, page.inVia, page.outVia].every((v) => v == null || text(v))
  )
}
export function validateNetwork(params: URLSearchParams, data: Result) {
  const { meta, items = [], center, target } = data
  const view = params.get('view') || 'overview'
  if (
    meta.project !== 'trwiki' ||
    !/^\d{8}$/.test(meta.date) ||
    !/^[a-f0-9]{64}$/.test(meta.version) ||
    (params.has('version') && params.get('version') !== meta.version) ||
    !Number.isFinite(Date.parse(meta.acquired)) ||
    !Array.isArray(meta.groups) ||
    !meta.groups.length ||
    meta.groups.length > 13 ||
    !meta.groups.every((g) => count(g.id) && count(g.size) && (g.id === 0 || text(g.title))) ||
    !count(meta.articles) ||
    !count(meta.links) ||
    !count(meta.counts.unmatched ?? 0) ||
    !Array.isArray(meta.matrix) ||
    meta.matrix.length !== meta.groups.length ||
    !meta.matrix.every(
      (row) => Array.isArray(row) && row.length === meta.groups.length && row.every(count),
    ) ||
    (view !== 'overview' && !data.items) ||
    !Array.isArray(items) ||
    items.length > 48 ||
    !items.every(validPage) ||
    (data.next != null && (!count(data.next) || data.next <= Number(params.get('after')))) ||
    (data.categories &&
      (!Array.isArray(data.categories) ||
        data.categories.length > 12 ||
        !data.categories.every((g) => count(g.id) && text(g.title)))) ||
    (view === 'category' && !text(data.label)) ||
    (view === 'article' &&
      !items.every((p) => p.kind && ['incoming', 'outgoing', 'mutual'].includes(p.kind))) ||
    (data.layout && !validLayout(data.layout, meta.version, center ? [center, ...items] : [])) ||
    ((view === 'article' || view === 'path') && !center) ||
    (center && (!validPage(center) || center.id !== Number(params.get('id')))) ||
    (view === 'path' &&
      (!target ||
        !data.status ||
        !['found', 'limited', 'disconnected'].includes(data.status) ||
        (data.status === 'found'
          ? items.length > 6 || items[0]?.id !== center?.id || items.at(-1)?.id !== target.id
          : items.length > 0))) ||
    (target && (!validPage(target) || target.id !== Number(params.get('target'))))
  )
    throw new Error()
  return data
}
