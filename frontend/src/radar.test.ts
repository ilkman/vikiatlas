import { expect, test } from 'vitest'
import { recordUrl, validateSample, type Change, type Sample } from './radarData'
import { initial, interrupted, reconcile, select, type Board } from './radarModel'
import { parseRoute } from './routes'

const time = (n: number) => new Date(Date.UTC(2026, 1, 1, 0, 0, n)).toISOString()
const row = (rcid: number, offset = 0): Change => ({
  rcid,
  ns: 0,
  title: 'İzmir',
  page: 11,
  kind: 'edit',
  timestamp: time(offset),
  bot: false,
  minor: false,
  redirect: false,
  revision: 50 + rcid,
  parent: 49 + rcid,
  log: null,
  before: 88,
  after: 90,
})
const sample = (end: number, items: Change[], partial = false): Sample => ({
  project: 'trwiki',
  items,
  start: time(end - 900),
  end: time(end),
  fetched_at: time(end),
  partial,
})

test('filters preserve source spelling, dotted and dotless I and separate article queues', () => {
  const data = sample(20, [
    row(1),
    { ...row(2), bot: true, minor: true },
    { ...row(3), page: 12, title: 'Iğdır' },
    { ...row(4), redirect: true },
    { ...row(5), ns: 1 },
    row(6, -600),
  ])
  expect(parseRoute('#/radar')).toEqual({ module: 'radar' })
  const result = select(data, { ...initial, title: 'I\u0307zmir', bot: 'true', minutes: '5' })
  expect(result.rows.map((e) => e.rcid)).toEqual([2])
  expect(result.lists.repeated.map((e) => e.rcid)).toEqual([1, 2, 6])
  expect(select(data, { ...initial, title: 'ığdır' }).rows[0].title).toBe('Iğdır')
  expect(
    select(data, { ...initial, minor: 'false', order: 'oldest', minutes: '5' }).rows.map(
      (e) => e.rcid,
    ),
  ).toEqual([3, 1])
  expect(recordUrl(row(1))).toBe('https://tr.wikipedia.org/w/index.php?oldid=50&diff=51')
})

test('malformed records and duplicate IDs cannot reach render', () => {
  const data = sample(0, [row(1)])
  expect(validateSample(data)).toBe(data)
  for (const entry of [
    { ...row(1), parent: null },
    { ...row(1), revision: 'unsafe' },
    { ...row(1), kind: 'unknown' },
    row(3, 10),
    row(1),
  ]) {
    expect(() => validateSample({ ...data, items: [row(1), entry as Change] })).toThrow()
  }
  expect(() => validateSample({ ...data, project: 'other' } as unknown as Sample)).toThrow()
})

test('new samples wait, disappearances retire text, and a cached response cannot close an interruption', () => {
  const a = sample(0, [row(2), row(1)])
  const first = interrupted(reconcile({}, a))
  const cached = reconcile(first, a)
  expect(cached.gap).toBe(time(0))
  expect(cached.until).toBeUndefined()
  const b = sample(22, [row(3, 20), { ...row(2), redirect: true }])
  const held = reconcile(cached, b)
  expect(held.shown?.items).toEqual([b.items[1]])
  expect(held.shown?.fetched_at).toBe(a.fetched_at)
  expect(held.until).toBe(b.end)
  const c = reconcile(held, sample(41, [row(4, 40), ...b.items]))
  expect(c.shown?.items).toEqual(held.shown?.items)
  expect(c.latest?.items.length).toBe(3)
  expect(reconcile(interrupted(c), c.latest!).until).toBeUndefined()
  expect(reconcile(c, b).gap).toBeTruthy()
})

test('10,000 synthetic deliveries across overlapping windows mark every injected gap', () => {
  let state: Board = {}
  const published = new Set<number>()
  let id = 0
  let deliveries = 0
  for (let n = 0; n < 100; n++) {
    const t = n * 20
    const down = [7, 42, 89].includes(n)
    if (down) state = interrupted(state)
    const clipped = [10, 20, 50].includes(n)
    // Four disjoint windows, four with 20 repeats, the other 92 with ten.
    const overlap = !n || clipped ? 0 : n <= 4 ? 20 : 10
    const retained = state.latest?.items.slice(0, overlap) ?? []
    const fresh = Array.from({ length: 100 - overlap }, () => row(++id, t)).reverse()
    const next = validateSample(sample(t, [...fresh, ...retained], clipped))
    deliveries += next.items.length
    state = reconcile(state, next)
    if (overlap) expect(state.shown?.items).toEqual(retained)
    const seen = new Set(overlap ? state.shown?.items.map((e) => e.rcid) : [])
    for (const event of next.items) {
      if (seen.has(event.rcid)) continue
      if (published.has(event.rcid)) throw new Error('Duplicate insertion')
      published.add(event.rcid)
    }
    state = { ...state, shown: state.latest }
    expect(!!state.gap).toBe(down || clipped)
    if (state.gap) {
      expect(state.gap).toBe(time(t - 20))
      expect(state.until).toBe(time(t))
      state = { ...state, gap: undefined, until: undefined }
    }
  }
  expect([deliveries, published.size]).toEqual([10000, 9000])
  expect(reconcile(state, sample(4000, [])).gap).toBe(state.latest?.end)
})
