import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { readFileSync } from 'node:fs'
import type { GraphData } from '../frontend/src/data'

const capture: GraphData = JSON.parse(readFileSync('frontend/public/data/istanbul.json', 'utf-8'))

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', (route) => {
    const url = new URL(route.request().url())
    if (url.pathname === '/api/graph' && url.searchParams.get('title') === 'İstanbul') {
      return route.fulfill({ json: capture })
    }
    return route.fulfill({ status: 503, json: { error: 'busy' } })
  })
})

test('source link is available in the footer and help on small screens', async ({ page }) => {
  await page.goto('/#/atlas')
  const source = page.locator('footer a').filter({ hasText: 'Kaynak kodu' })
  await expect(source).toBeVisible()
  const sha = process.env.VIKIATLAS_EXPECT_REVISION
  const url = 'https://github.com/ilkman/vikiatlas' + (sha ? '/tree/' + sha : '')
  await expect(source).toHaveAttribute('href', url)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: 'Yardım ve kaynaklar' }).click()
  const link = page.getByRole('dialog').getByRole('link', { name: /Kaynak kodu/ })
  await expect(link).toBeVisible()
  await expect(link).toHaveAttribute('href', url)
})

test('filters and list match the directed graph and support keyboard selection', async ({
  page,
}) => {
  await page.goto('/#/atlas')
  const nodes = page.locator('.dot-node')
  await expect(nodes).toHaveCount(capture.nodes.length - 1)
  await expect(page.locator('.totals')).toContainText(capture.edges.length + ' bağlantı')
  const count = await page.locator('.dot-node.mutual').count()
  await page.locator('.legend .mutual').click()
  await expect(nodes).toHaveCount(capture.nodes.length - 1 - count)
  await page.getByRole('button', { name: 'Filtreler' }).click()
  await page.getByRole('button', { name: 'Sıfırla', exact: true }).click()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Liste', exact: true }).click()
  await expect(page.locator('.list-row')).toHaveCount(capture.nodes.length - 1)
  await page.locator('summary').first().click()
  await expect(page.locator('details[open] button').first()).toBeVisible()
  await page.getByRole('button', { name: 'Grafik', exact: true }).click()
  await page.getByRole('button', { name: 'Yakınlaştır' }).click()
  await expect(page.locator('svg.canvas > g')).toHaveAttribute('transform', /scale\(1.25\)/)
  await nodes.first().press('Enter')
  await expect(page.getByRole('alert')).toContainText('İstek sınırına')
  await expect(page.getByRole('heading', { name: 'İstanbul' })).toBeVisible()
})

test('search, whitespace change, pagination, keyboard and empty graph', async ({ page }) => {
  const target = capture.nodes[1]
  await page.route('**/api/search?**', (route) => {
    const offset = new URL(route.request().url()).searchParams.get('offset')
    return route.fulfill({
      json: {
        project: 'trwiki',
        hits: offset === '0' ? [capture.center] : [target],
        next_offset: offset === '0' ? 8 : null,
        fetched_at: capture.fetched_at,
      },
    })
  })
  await page.route('**/api/graph?**', (route) =>
    new URL(route.request().url()).searchParams.get('title') === target.title
      ? route.fulfill({
          json: { ...capture, center: target, extract: '', nodes: [target], edges: [] },
        })
      : route.fallback(),
  )
  await page.goto('/#/atlas')
  await expect(page.locator('.hub')).toBeVisible()
  await page.keyboard.press('/')
  const box = page.getByRole('combobox')
  await expect(box).toBeFocused()
  await box.fill('i')
  await expect(page.getByRole('option')).toHaveText('İstanbul')
  await box.fill('i ')
  await expect(page.getByRole('option')).toHaveText('İstanbul')
  await page.getByRole('button', { name: 'Sonraki' }).click()
  await expect(page.getByRole('option')).toHaveText(target.title)
  await box.press('Enter')
  await expect(page.getByRole('heading', { name: target.title })).toBeVisible()
  await expect(page.locator('.totals')).toContainText('0 bağlantı')
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'İstanbul' })).toBeVisible()
})

test('theme, language, saved titles and history', async ({ page }) => {
  await page.goto('/#/atlas')
  await page.getByRole('button', { name: 'Kaydet', exact: true }).click()
  await page.getByRole('button', { name: 'Koyu tema' }).click()
  await page.getByRole('button', { name: /Arayüz dili/ }).click()
  await page.getByRole('button', { name: 'English' }).click()
  await page.reload()
  await expect(page.locator('html')).toHaveClass('dark')
  await page.getByRole('button', { name: 'Saved', exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('İstanbul')
  await page.getByRole('button', { name: 'Remove İstanbul' }).click()
  await expect(page.getByRole('dialog')).toContainText('bookmark')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'History' }).click()
  await page.getByRole('button', { name: 'Clear history' }).click()
  await expect(page.getByRole('dialog')).toContainText('this tab')
})

test('network failure displays the archived example, with mobile focus isolation', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route('**/api/graph?**', (route) => route.abort())
  await page.goto('/#/atlas')
  await expect(page.locator('.status')).toContainText('Kayıtlı örnek')
  await page.locator('.mobile-title').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('/')
  await expect(page.locator('.search input')).not.toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.locator('.mobile-title')).toBeFocused()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
})

test('automated accessibility scan in both themes', async ({ page }) => {
  await page.goto('/#/atlas')
  await expect(page.locator('.hub')).toBeVisible()
  for (const dark of [false, true]) {
    if (dark) await page.getByRole('button', { name: 'Koyu tema' }).click()
    const result = await new AxeBuilder({ page }).analyze()
    expect(result.violations.map((v) => [v.id, v.nodes[0].failureSummary])).toEqual([])
  }
})
