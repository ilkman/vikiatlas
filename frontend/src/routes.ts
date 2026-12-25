import { useEffect, useState } from 'react'
import { HOME } from './data'

export const tasks = ['citations', 'inline', 'orphan', 'uncategorized', 'cleanup', 'red'] as const
export type Task = (typeof tasks)[number]
export type Scope = 'all' | 'topic' | 'category'
export type Selection = { kind: Task; scope: Scope; q: string; offset: number }
type Route =
  | { module: 'network'; params: URLSearchParams }
  | { module: 'radar' }
  | { module: 'health'; title: string; expected: string | null }
  | { module: 'home' }
  | { module: 'explore'; title: string }
  | ({ module: 'discover' } & Selection)

export function feed(
  kind: Task,
  q = kind === 'red' ? 'Ankara' : '',
  scope: Scope = 'all',
  offset = 0,
): Selection {
  return { kind, q, scope, offset }
}
export const atlasLink = (title = HOME) => '#/atlas?' + new URLSearchParams({ title })
export const healthLink = (title = 'Ferrari', id?: number) =>
  '#/health?' + new URLSearchParams(id ? { title, id: String(id) } : { title })
export function queryString({ kind, q, scope, offset }: Selection) {
  const params = new URLSearchParams({ kind })
  if (q) params.set('q', q)
  if (scope !== 'all') params.set('scope', scope)
  if (offset) params.set('offset', String(offset))
  return params.toString()
}
export const discoveryLink = (s: Selection = feed('citations')) => '#/discover?' + queryString(s)

export function parseRoute(hash: string): Route {
  if (!hash || hash === '#/' || hash === '#') return { module: 'home' }
  const [path, params] = hash.slice(1).split('?')
  const p = new URLSearchParams(params)
  if (path === '/network') return { module: 'network', params: p }
  if (path === '/radar') return { module: 'radar' }
  if (path === '/health')
    return { module: 'health', title: p.get('title') || 'Ferrari', expected: p.get('id') }
  if (path === '/atlas') return { module: 'explore', title: p.get('title') || HOME }
  if (path === '/discover') {
    const kind = tasks.find((k) => k === p.get('kind')) ?? 'citations'
    const scope = p.get('scope')
    const offset = Number(p.get('offset'))
    return {
      module: 'discover',
      ...feed(
        kind,
        p.get('q') ?? undefined,
        scope === 'topic' || scope === 'category' ? scope : 'all',
        offset >= 0 && offset <= 72 && offset % 12 === 0 ? offset : 0,
      ),
    }
  }
  // Keep article links copied by the foundation build working.
  try {
    return { module: 'explore', title: decodeURIComponent(hash.slice(1)) }
  } catch {
    return { module: 'explore', title: HOME }
  }
}

export function useRoute() {
  const [route, set] = useState(() => parseRoute(location.hash))
  useEffect(() => {
    const change = () => set(parseRoute(location.hash))
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  return route
}
