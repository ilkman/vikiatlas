import { describe, expect, it } from 'vitest'
import { link, request, validateNetwork, type Meta, type Page } from './networkData'
import { parseRoute } from './routes'
import { project } from './NetworkMap'

const meta: Meta = {
  project: 'trwiki',
  articles: 2,
  links: 1,
  version: 'a'.repeat(64),
  date: '20261201',
  acquired: '2026-12-01T10:00:00Z',
  counts: {},
  groups: [{ id: 0, title: null, size: 2 }],
  matrix: [[1]],
}
const page: Page = {
  id: 1,
  title: 'Iğdır',
  revision: 4,
  item: null,
  hub: 0,
  incoming: 1,
  outgoing: 0,
  unmatched: 0,
}
describe('snapshot boundaries', () => {
  it('passes only recognized parameters, preserving Turkish Unicode', () => {
    const route = parseRoute(
      link({ view: 'search', q: 'İzmir ı', version: meta.version }) + '&other=x',
    )
    if (route.module !== 'network') throw Error()
    expect(request(route.params).get('q')).toBe('İzmir ı')
    expect(request(route.params).has('other')).toBe(false)
  })
  it('rejects invalid groups, path claims, stale versions and partial shapes', () => {
    const params = new URLSearchParams('view=article&id=1')
    const good = { meta, center: page, items: [] }
    expect(validateNetwork(params, good)).toBe(good)
    for (const invalid of [
      { ...good, center: undefined },
      { ...good, items: [page] },
      { ...good, meta: { ...meta, matrix: [[]] } },
      { ...good, meta: { ...meta, groups: [] } },
    ]) {
      expect(() => validateNetwork(params, invalid)).toThrow()
    }
    expect(() => validateNetwork(new URLSearchParams('view=path&id=1&target=1'), good)).toThrow()
    params.set('version', 'b'.repeat(64))
    expect(() => validateNetwork(params, good)).toThrow()
  })
  it.each([1, 12, 24, 48])(
    'places %i neighbors deterministically without duplicate positions',
    (n) => {
      const dots = Array.from({ length: n }, (_, id) => ({
        id,
        title: 'A',
        href: '#',
        note: '',
        kind: 'mutual' as const,
      }))
      const result = project(dots)
      expect(project(dots)).toEqual(result)
      expect(new Set(result.map((p) => [p.x, p.y].join(','))).size).toBe(n)
      expect(result.every((p) => p.distance > 100 && p.distance <= 301)).toBe(true)
    },
  )
})
