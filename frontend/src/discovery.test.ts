import { afterEach, expect, test, vi } from 'vitest'
import { fetchData, edgeUrl, wikiUrl, type Discovery } from './data'
import { parseRoute, atlasLink, discoveryLink, feed } from './routes'

afterEach(() => vi.unstubAllGlobals())

test('routes preserve legacy deep links and Turkish filters', () => {
  expect(parseRoute('')).toEqual({ module: 'home' })
  expect(parseRoute('#%C4%B0zmir')).toEqual({ module: 'explore', title: 'İzmir' })
  expect(parseRoute(atlasLink('Iğdır & İzmir?'))).toEqual({
    module: 'explore',
    title: 'Iğdır & İzmir?',
  })
  const selected = feed('orphan', 'Iğdır', 'category', 24)
  expect(parseRoute(discoveryLink(selected))).toEqual({ module: 'discover', ...selected })
  expect(parseRoute('#/discover?kind=fake&offset=1')).toEqual({
    module: 'discover',
    ...feed('citations'),
  })
})

test('fixed source URLs isolate titles from query parameters', () => {
  const title = 'A&action=delete#B'
  const edge = new URL(edgeUrl({ id: 42, title: 'Başlık' }, { id: 13, title }))
  expect(edge.searchParams.get('action')).toBe('query')
  expect(edge.searchParams.get('pltitles')).toBe(title)
  const page = new URL(wikiUrl('//example.org/' + title))
  expect(page.host).toBe('tr.wikipedia.org')
  expect(page.searchParams.has('action')).toBe(false)
})

const item = { page: { id: 123, title: 'İzmir' }, revision: 55, target: null }
const payload: Discovery = {
  kind: 'citations',
  scope: 'all',
  q: '',
  source: 'Şablon:Ek kaynak gerekli',
  project: 'trwiki',
  next_offset: 12,
  partial: false,
  items: [item],
  fetched_at: '2026-01-02T03:04:05Z',
}
test.each([
  { kind: 'cleanup' },
  { source: '' },
  { q: null },
  { project: 'enwiki' },
  { fetched_at: 'yesterday' },
  { next_offset: 48 },
  { items: [item, item] },
  { items: [{ ...item, target: 'invalid' }] },
  { items: [{ ...item, revision: 0 }] },
])('rejects invalid discovery response %#', async (change) => {
  vi.stubGlobal('fetch', async () => Response.json({ ...payload, ...change }))
  await expect(
    fetchData('/api/discover?kind=citations', new AbortController().signal),
  ).rejects.toThrow()
})
