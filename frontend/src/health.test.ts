import { test, expect } from 'vitest'
import { healthLink, parseRoute } from './routes'
import { shared, joinSurvey, validReport, type Report, type Survey } from './healthData'
import type { Page } from './networkData'

test('preserve source spelling and expected ID in fragment', () => {
  const title = 'İzmir & Iğdır?'
  expect(parseRoute(healthLink(title, 35))).toEqual({ module: 'health', title, expected: '35' })
})
test('metadata pairing needs a matching identifier and unambiguous fields', () => {
  const a = { section: 0, isbn: '9780306406157', title: 'A' }
  expect(shared(a, [{ ...a, title: 'B' }])).toBe(0)
  expect(shared(a, [{ ...a, unchecked: true }])).toBe(-1)
  expect(shared({ ...a, unchecked: true }, [a])).toBe(-1)
  expect(shared(a, [{ title: 'A', section: 0 }])).toBe(-1)
})
test('a map observation needs matching identity, with separate revision evidence', () => {
  const p = { id: 1, title: 'Iğdır', revision: 4, tags: ['Güncelle'] }
  const pages = [{ ...p, revision: 2 } as unknown as Page]
  const data: Survey = {
    project: 'trwiki',
    partial: false,
    pages: [p],
    fetched_at: new Date().toISOString(),
  }
  expect(joinSurvey(data, pages)).toEqual([{ ...p, old: 2 }])
  expect(joinSurvey({ ...data, pages: [{ ...p, title: 'Moved' }] }, pages)).toEqual([])
  expect(() => joinSurvey({ ...data, pages: [{ ...p, id: 2 }] }, pages)).toThrow()
  expect(() => joinSurvey({ ...data, pages: [p, p] }, pages)).toThrow()
})
test('reject unsupported recommendations, invalid links and inconsistent totals', () => {
  const now = new Date().toISOString()
  const data: Report = {
    project: 'trwiki',
    id: 10,
    title: 'Iğdır',
    revision: 5,
    timestamp: now,
    fetched_at: now,
    item: null,
    partial: false,
    tags: [],
    markers: [],
    references: [{ section: 0 }],
    sections: [{ title: '', level: 1, refs: 1 }],
    section_count: 0,
    ref_count: 1,
    clipped: [],
    categories: [],
    links: [],
    images: [],
    redirected_from: null,
  }
  expect(validReport(data)).toBe(true)
  for (const ref of [
    { dead: true },
    { missing_title: true },
    { reuse: 1, call: true },
    { section: 1 },
    { duplicate: 1 },
  ])
    expect(validReport({ ...data, references: [{ section: 0, ...ref }] })).toBe(false)
  expect(validReport({ ...data, ref_count: 2 })).toBe(false)
  expect(
    validReport({ ...data, markers: [{ section: 0, template: 'Güncelle', spelling: 'Güncelle' }] }),
  ).toBe(false)
})
