import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const meta = {
  project: 'trwiki',
  date: '20261201',
  version: 'a'.repeat(64),
  acquired: '2026-12-02T00:00:00Z',
  articles: 4,
  links: 3,
  counts: { unmatched: 1 },
  groups: [
    { id: 1, title: 'İstanbul', size: 1 },
    { id: 0, title: null, size: 3 },
  ],
  matrix: [
    [0, 1],
    [1, 1],
  ],
}
const center = {
  id: 1,
  title: 'İstanbul',
  hub: 0,
  revision: 55,
  item: 'Q406',
  incoming: 1,
  outgoing: 2,
  unmatched: 1,
}
const dest = {
  ...center,
  id: 2,
  title: 'Iğdır',
  item: null,
  hub: 1,
  kind: 'mutual',
  outVia: 'Eski',
}
const other = { ...center, id: 3, title: '<i>Örnek</i>', kind: 'outgoing' }
test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', (route) => {
    const url = new URL(route.request().url())
    if (url.pathname !== '/api/network') return route.abort()
    const p = url.searchParams
    const view = p.get('view')
    if (p.get('version') === 'b'.repeat(64))
      return route.fulfill({ status: 409, json: { error: 'replaced' } })
    const items = p.get('after')
      ? [other]
      : p.get('direction') === 'mutual'
        ? [dest]
        : [dest, other]
    const payload =
      view === 'path'
        ? { center, target: dest, status: 'found', items: [center, dest] }
        : view === 'article'
          ? {
              center: p.get('id') === '2' ? dest : center,
              categories: [{ id: 4, title: 'Örnekler' }],
              items,
              next: p.has('after') ? null : 3,
            }
          : view === 'category'
            ? { items, label: 'Örnekler' }
            : view === 'overview' || !view
              ? {}
              : { items: [dest] }
    return route.fulfill({ json: { meta, ...payload } })
  })
})
test('keyboard drill-down, graph/list direction parity, evidence and path', async ({ page }) => {
  await page.goto('/#/network')
  await expect(page.locator('.map-dot')).toHaveCount(1)
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await page.locator('.map-dot').first().press('Enter')
  await page.getByRole('button', { name: '0–1 gelen bağlantı' }).click()
  await expect(page.locator('.net-caption')).toContainText('güncel bağlantılar')
  await page.locator('.net-rows a').first().click()
  await expect(page.locator('.net-detail h2')).toHaveText('Iğdır')
  await page.goto('/#/network?view=article&id=1')
  await expect(page.locator('.map-dot')).toHaveCount(2)
  await page.locator('.network-map>svg').press('+')
  await expect(page.locator('.network-map>svg>g')).toHaveAttribute('transform', /1.25/)
  await page.getByRole('button', { name: 'Karşılıklı' }).click()
  await expect(page.locator('.map-dot')).toHaveCount(1)
  await page.getByRole('button', { name: 'Liste', exact: true }).click()
  await expect(page.locator('.net-rows a')).toHaveCount(1)
  await expect(page.locator('.net-rows')).toContainText('Eski')
  await page.getByRole('button', { name: /Sonraki/ }).click()
  await expect(page.locator('.net-rows strong')).toHaveText('<i>Örnek</i>')
  await expect(page.locator('.net-rows i')).toHaveCount(0)
  await expect(page.locator('.net-actions a').nth(1)).toHaveAttribute('href', /kind=red/)
  await page.getByText('Kategoriler', { exact: true }).click()
  await page.locator('.net-category').click()
  await expect(page.locator('.net-tools')).toContainText('Örnekler')
  await page.goBack()
  const target = page.getByRole('textbox', { name: 'Hedef maddeyi ara' })
  await target.fill('ığ')
  await target.press('Enter')
  await page.locator('.net-rows a').click()
  await expect(page.locator('.net-path')).toContainText('En kısa yönlü yol')
  await expect(page.locator('.net-rows a')).toHaveCount(2)
  await page.locator('.net-actions a[href="#/radar"]').click()
  await expect(page.locator('.radar input').first()).toHaveValue('İstanbul')
})
test('a budget limit does not draw an unobserved connection', async ({ page }) => {
  await page.route('**/api/network**', (route) =>
    route.fulfill({ json: { meta, center, target: dest, items: [], status: 'limited' } }),
  )
  await page.goto('/#/network?view=path&id=1&target=2')
  await expect(page.locator('.net-path')).toContainText('bilinmiyor')
  await expect(page.locator('.net-path')).not.toContainText('→')
  await expect(page.locator('.net-path svg')).toHaveCount(0)
})
test('dark narrow list, search and replacement warning', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 820 })
  await page.addInitScript(() => {
    localStorage.setItem('va1.lang', 'en')
    localStorage.setItem('va1.theme', 'dark')
  })
  await page.goto('/#/network?view=article&id=1')
  await expect(page.locator('.net-rows a')).toHaveCount(2)
  expect(await page.locator('main').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await page.getByRole('button', { name: 'Article details and path search' }).click()
  await expect(page.locator('#net-detail')).toBeFocused()
  const input = page.getByRole('textbox', { name: 'Search snapshot titles' })
  await input.fill('ığ')
  await input.press('Enter')
  await expect(page.locator('.net-rows')).toContainText('Iğdır')
  await page.goto('/#/network?version=' + 'b'.repeat(64))
  await expect(page.getByRole('alert')).toContainText('Snapshot replaced')
})
test('unconfigured local snapshot links back to focused explorer', async ({ page }) => {
  await page.route('**/api/network**', (route) =>
    route.fulfill({ status: 503, json: { error: 'offline' } }),
  )
  await page.goto('/#/network')
  await expect(page.getByRole('alert')).toContainText('ayarlanmamış')
  await expect(page.locator('.net-error a').nth(1)).toHaveAttribute('href', /^#\/atlas/)
})

test('structural map, keyboard zoom, title suggestions, layers and text access', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const common = { x: 750000, y: 500000, zone: 0, sector: 0, external: 0, peer: 2 }
  const group = { ...common, id: 1, title: center.title, size: 3 }
  const layout = {
    method: 1,
    version: meta.version,
    digest: 'd'.repeat(64),
    zones: 2,
    sectors: 2,
    singles: 1,
    groups: [group],
    flows: [],
    places: { 1: common, 2: { ...common, x: 760000, peer: 1 } },
  }
  await page.route('**/api/network**', (route) => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith('/tiles')) {
      return route.fulfill({
        json: {
          version: meta.version,
          digest: layout.digest,
          regions: [group],
          points: [
            [1, 750000, 500000, 0, 0, 2, 2, 0, 2, 'İstanbul'],
            [2, 760000, 500000, 0, 0, 1, 1, 0, 1, 'Iğdır'],
          ],
        },
      })
    }
    const view = url.searchParams.get('view')
    return route.fulfill({
      json: {
        meta,
        ...(view === 'search'
          ? { items: [dest] }
          : view === 'article'
            ? { layout, center: dest, items: [{ ...center, kind: 'mutual' }] }
            : { layout }),
      },
    })
  })
  await page.goto('/#/network')
  const world = page.locator('.world')
  const ready = () => expect(world).toHaveAttribute('data-ready', 'true')
  await ready()
  const canvas = world.locator('canvas').first()
  await canvas.press('+')
  await canvas.press('+')
  await expect(page.locator('.world-scale')).toContainText('Bölgeler')
  await ready()
  await page.getByRole('button', { name: 'Görünür maddeler' }).click()
  await expect(page.locator('.visible-list .net-rows a')).toHaveCount(2)
  await page.locator('.visible-list summary').click()
  await page.locator('.visible-list details button').press('Enter')
  await ready()
  await expect(page.locator('.world-scale')).toContainText('Maddeler')
  await page.getByLabel('Arka plan').selectOption('low')
  await expect(page.locator('.visible-list .net-rows a')).toHaveCount(1)
  await expect(page.locator('.visible-list .net-rows')).toContainText('Iğdır')
  await page.locator('.visible-list input').fill('ığ')
  await expect(page.locator('.visible-list .net-rows a')).toHaveCount(1)
  await canvas.press('Home')
  await ready()
  await page.getByLabel('Arka plan').selectOption('incoming')
  await page.locator('.communities button').first().press('Enter')
  await expect(page.locator('.world-scale')).toContainText('3.5×')
  await ready()
  const lookup = page.getByRole('textbox', { name: 'Ağda başlık ara' })
  await lookup.fill('ığ')
  await expect(page.locator('.net-hits')).toContainText('Iğdır')
  await lookup.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(page.locator('.net-detail h2')).toHaveText('Iğdır')
  await ready()
  await canvas.press('Home')
  await expect(page.locator('.world-scale')).toContainText('1.0×')
  await lookup.fill('ığ')
  await expect(page.locator('.net-hits')).toContainText('Iğdır')
  await lookup.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(page.locator('.world-scale')).toContainText('14.0×')
  await ready()
  await world.locator('summary').click()
  await page.getByLabel('Yalnız seçimi göster').check()
  await expect(page.locator('.world-foot')).toContainText('Örneklem · 0')
  let probes = 0
  await page.route('**/api/article/survey?*', (route) => {
    probes++
    expect(new URL(route.request().url()).searchParams.getAll('ids')).toEqual(['2', '1'])
    return route.fulfill({
      json: {
        project: 'trwiki',
        partial: false,
        fetched_at: new Date().toISOString(),
        pages: [
          { ...center, title: 'Başka', tags: ['Düzenle'] },
          { ...dest, revision: 58, tags: ['Kaynak belirt'] },
        ],
      },
    })
  })
  await page.locator('.survey>button').press('Enter')
  await expect(page.locator('.survey')).toContainText('1/2')
  await expect(page.locator('.survey')).toContainText('2026-12-01')
  await expect(page.locator('.survey')).toContainText('Sürüm değişti')
  await expect(page.locator('.survey')).not.toContainText('Düzenle')
  await page.locator('.survey-tools button').last().click()
  await expect(page.locator('.survey a').first()).toHaveAttribute('href', /health.*id=2/)
  expect(probes).toBe(1)
  await page.getByRole('button', { name: 'Liste', exact: true }).click()
  await expect(page.locator('.net-rows')).toContainText('İstanbul')
  await page.goBack()
  await ready()
  await expect(page.locator('.world-scale')).toContainText('3.5×')
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([])
})

test('community evidence separates group shares and category totals on a phone', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const group = {
    x: 350000,
    y: 600000,
    id: 1,
    title: 'İstanbul',
    size: 100,
    zone: 0,
    sector: 0,
    external: 0,
    peer: 0,
    evidence: [{ id: 14, title: '<i>İller</i>', members: 5, total: 9, item: 'Q123' }],
  }
  const layout = {
    method: 2,
    version: meta.version,
    digest: 'd'.repeat(64),
    zones: 2,
    sectors: 2,
    singles: 0,
    groups: [group],
    centers: [[750000, 500000]],
    flows: [],
    places: {},
  }
  await page.route('**/api/network**', (route) =>
    route.fulfill({
      json: route.request().url().includes('/tiles')
        ? { version: meta.version, digest: layout.digest, points: [], regions: [] }
        : { meta: { ...meta, articles: 1000 }, layout },
    }),
  )
  await page.goto('/#/network')
  await page.locator('.communities button').press('Enter')
  await expect(page.locator('.world-scale')).toContainText('5.5×')
  await page.locator('.evidence-jump').press('Enter')
  const panel = page.locator('.map-evidence')
  await expect(panel).toBeFocused()
  await expect(panel).toContainText('5 / 100')
  await expect(panel).toContainText('Tüm ağ · 9')
  await expect(panel).toContainText('%10')
  await expect(panel.locator('i')).toHaveCount(0)
  await expect(panel.locator('a[lang=tr]').last()).toHaveAttribute(
    'href',
    /view=category&id=14&version=a{64}/,
  )
  await expect(panel.locator('a[target]')).toHaveAttribute(
    'href',
    'https://www.wikidata.org/wiki/Q123',
  )
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([])
})

test('map rendering failure retains anchor navigation', async ({ page }) => {
  await page.route('**/api/network**', (route) => {
    if (route.request().url().includes('/tiles'))
      return route.fulfill({ status: 409, json: { error: 'replaced' } })
    return route.fulfill({
      json: {
        meta,
        layout: {
          method: 1,
          version: meta.version,
          digest: 'd'.repeat(64),
          zones: 1,
          sectors: 1,
          singles: 0,
          groups: [],
          places: {},
          flows: [],
        },
      },
    })
  })
  await page.goto('/#/network')
  await expect(page.getByRole('alert')).toContainText('Harita yüklenemedi')
  await page.getByRole('button', { name: 'Referans listesi' }).click()
  await expect(page.locator('.net-rows a')).toHaveCount(1)
})
