import { afterEach, describe, expect, test, vi } from 'vitest'
import { failure, fetchData, model, relation, timestamp, type GraphData } from './data'
import { translations } from './i18n'
import capture from '../public/data/istanbul.json'

afterEach(() => {
  vi.unstubAllGlobals()
})

test.each([
  { extract: { text: 'unexpected object' } },
  { revision: -1 },
  { center: { ...capture.center, title: 'renamed' } },
  { edges: [...capture.edges, [capture.center.id, capture.center.id]] },
  { edges: [...capture.edges, [1, 2, 3]] },
])('rejects invalid graph data before rendering %#', async (change) => {
  vi.stubGlobal('fetch', async () => Response.json({ ...capture, ...change }))
  await expect(fetchData('/api/graph', new AbortController().signal)).rejects.toThrow()
})

test('rejects unexpected search pagination values', async () => {
  vi.stubGlobal('fetch', async () =>
    Response.json({
      project: 'trwiki',
      fetched_at: capture.fetched_at,
      hits: [],
      next_offset: 80,
    }),
  )
  await expect(fetchData('/api/search?q=A', new AbortController().signal)).rejects.toThrow()
})

describe('atlas model', () => {
  const d = capture as GraphData
  const { graph, neighbors } = model(d)

  test('preserves directions and ranks by sampled degree', () => {
    expect(graph.order).toBe(d.nodes.length)
    expect(graph.size).toBe(d.edges.length)
    expect(neighbors.map((n) => n.degree)).toEqual(
      neighbors.map((n) => n.degree).sort((a, b) => b - a),
    )
    for (const n of neighbors) {
      expect(graph.hasEdge(n.id, d.center.id)).toBe(n.kind !== 'outgoing')
      expect(graph.hasEdge(d.center.id, n.id)).toBe(n.kind !== 'incoming')
      expect(relation(graph, d.center.id, n.id)).toBe(n.kind)
    }
  })
  test('allows an isolated center', () => {
    expect(model({ ...d, nodes: [d.center], edges: [] }).neighbors).toEqual([])
  })
  test('formats dated captures in both UI locales', () => {
    expect(timestamp(d.fetched_at, 'tr')).not.toBe(timestamp(d.fetched_at, 'en'))
    expect(Object.keys(translations.en).sort()).toEqual(Object.keys(translations.tr).sort())
  })
  test('never displays raw server errors', () => {
    expect(failure(new Error('private trace'))).toBe('failed')
    expect(failure(new Error('busy'))).toBe('busy')
  })
})
