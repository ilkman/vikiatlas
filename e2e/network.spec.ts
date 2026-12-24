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
