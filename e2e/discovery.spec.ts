import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { readFileSync } from 'node:fs'
import type { GraphData } from '../frontend/src/data'

const graph: GraphData = JSON.parse(readFileSync('frontend/public/data/istanbul.json', 'utf8'))
const article = graph.center
const sample = {
  project: 'trwiki',
  kind: 'citations',
  scope: 'all',
  q: '',
  partial: false,
  next_offset: 12,
  source: 'Şablon:Ek kaynak gerekli',
  fetched_at: '2020-01-01T10:00:00Z',
  items: [{ page: article, revision: graph.revision, target: null }],
}
test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url())
    const p = url.searchParams
    if (url.pathname === '/api/graph') return route.fulfill({ json: graph })
    if (url.pathname !== '/api/discover') return route.fulfill({ status: 503 })
    const q = p.get('q') ?? ''
    const kind = p.get('kind')
    if (kind === 'red')
      return route.fulfill({
        json: {
          ...sample,
          kind,
          q,
          source: article.title,
          items: [{ ...sample.items[0], target: 'A&B <img src=x>' }],
          next_offset: null,
        },
      })
    return route.fulfill({
      json: {
        ...sample,
        kind,
        q,
        scope: p.get('scope') ?? 'all',
        ...(p.has('offset') ? { next_offset: null, items: [] } : {}),
      },
    })
  })
})

async function accessible(page: Page) {
  const result = await new AxeBuilder({ page }).analyze()
  expect(
    result.violations.map((v) => [v.id, v.nodes[0].target, v.nodes[0].failureSummary]),
  ).toEqual([])
}

test('home fetches one feed, has dated evidence, local bookmarks, no third-party reads', async ({
  page,
}) => {
  const requests: string[] = []
  page.on('request', (req) => requests.push(req.url()))
  await page.goto('/')
  await expect(page.locator('.work-row')).toHaveCount(1)
  await expect(page.locator('.caution')).toContainText('eski')
  await page.locator('summary').press('Enter')
  await expect(page.locator('.proof time')).toHaveAttribute('datetime', sample.fetched_at)
  await expect(page.locator('.proof a').first()).toHaveAttribute('href', /oldid=38850802/)
  await expect(page.locator('.proof a').last()).toHaveAttribute('href', /curid=13855&action=edit/)
  await page.getByRole('button', { name: 'Kaydet · İstanbul' }).click()
  await page.getByRole('button', { name: 'Kaydedilenler', exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('İstanbul')
  expect(requests.filter((r) => r.includes('/api/'))).toHaveLength(1)
  expect(requests.every((r) => new URL(r).origin === 'http://127.0.0.1:8181')).toBe(true)
  await page.keyboard.press('Escape')
  await accessible(page)
})

test('filters, paging, empty results, legacy deep links and Back', async ({ page }) => {
  await page.goto('/')
  await page.getByText('Listeyi aç').click()
  await page.getByLabel('Arama kapsamı').selectOption('category')
  await page.locator('#term').fill('İzmir')
  await page.locator('#term').press('Enter')
  await expect(page.locator('.provenance')).toContainText('Kategori:İzmir')
  await page.getByText('Sonraki', { exact: true }).click()
  await expect(page.locator('.feed-state')).toContainText('doğrulanmış aday yok')
  await page.goBack()
  await expect(page.locator('#term')).toHaveValue('İzmir')
  await page.locator('.work-row .row-tools a').first().click()
  await expect(page.locator('.hub')).toBeVisible()
  await expect(page.locator('.article-link[href^="#/network"]')).toHaveAttribute(
    'href',
    '#/network?view=article&id=' + article.id,
  )
  await page.locator('.article-link[href*="kind=red"]').click()
  await expect(page.locator('#term')).toHaveValue('İstanbul')
  await page.goBack()
  await expect(page.locator('.hub')).toBeVisible()
  await page.goto('/#%C4%B0stanbul')
  await expect(page.locator('.hub')).toBeVisible()
})

test('red links are plain text with source verification and no creation shortcut', async ({
  page,
}) => {
  await page.goto('/#/discover?kind=red&q=İstanbul')
  await expect(page.locator('.work-name h3')).toHaveText('A&B <img src=x>')
  await expect(page.locator('.work-row img')).toHaveCount(0)
  await expect(page.locator('.feed-head')).toContainText('kayda değerlik kanıtı değildir')
  await page.locator('summary').click()
  const href = new URL((await page.locator('.handoff').getAttribute('href'))!)
  expect(href.searchParams.get('search')).toBe('A&B <img src=x>')
  expect(href.searchParams.has('action')).toBe(false)
  await expect(page.locator('.proof a').last()).toHaveAttribute('href', /curid=13855&action=edit/)
  await accessible(page)
  await page.getByRole('button', { name: 'Koyu tema' }).click()
  await page.getByRole('button', { name: /Arayüz dili/ }).click()
  await page.getByText('English', { exact: true }).click()
  await expect(page.locator('.feed-head')).toContainText('notability')
  for (const width of [1024, 810, 720, 390, 320]) {
    await page.setViewportSize({ width, height: 800 })
    expect(
      await page.evaluate(() =>
        ['header', 'main', 'footer'].map((s) => {
          const node = document.querySelector(s)!
          return node.scrollWidth - node.clientWidth
        }),
      ),
    ).toEqual([0, 0, 0])
  }
  await accessible(page)
})

test('no evidence claim during error, retry, stale refresh and partial results', async ({
  page,
}) => {
  let attempt = 0
  await page.route('**/api/discover?**', (route) => {
    attempt++
    return attempt === 2
      ? route.fulfill({
          json: { ...sample, kind: 'orphan', source: 'Şablon:Öksüz', partial: true, items: [] },
        })
      : route.fulfill({ status: 503, json: { error: 'busy' } })
  })
  await page.goto('/#/discover?kind=orphan')
  await expect(page.getByRole('alert')).toContainText('İstek sınırı')
  await expect(page.locator('.feed')).not.toContainText('Öksüz şablonu var')
  await page.getByText('Yeniden dene').click()
  await expect(page.locator('.feed')).toContainText('doğrulanabilen')
  await page.getByRole('button', { name: 'Veriyi yeniden iste' }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.locator('.feed')).toContainText('eski')
})

test('new scope cancels a late result without a hidden graph load', async ({ page }) => {
  let release!: () => void
  const gate = new Promise<void>((r) => {
    release = r
  })
  await page.route('**/api/discover?kind=citations', async (route) => {
    await gate
    await route.fulfill({ json: sample })
  })
  await page.goto('/')
  await expect(page.locator('.feed-state')).toContainText('Yükleniyor')
  await page.locator('.task-menu .red').click()
  await expect(page.locator('.work-name h3')).toContainText('A&B')
  release()
  await expect(page.locator('.feed-title')).toContainText('Kırmızı bağlantılar')
  await expect(page.locator('.work-name h3')).toContainText('A&B')
})

test('dense graph defers proofs, preserves directions, and filters without extra reads', async ({
  page,
}) => {
  const edges = graph.nodes.flatMap((a) =>
    graph.nodes.filter((b) => a.id !== b.id).map((b) => [a.id, b.id]),
  )
  let reads = 0
  await page.route('**/api/graph?**', (route) => {
    reads++
    return route.fulfill({
      json: {
        ...graph,
        nodes: graph.nodes.map((n, i) =>
          i === 1 ? { ...n, title: 'İstanbul Büyükşehir Belediyesi' } : n,
        ),
        edges,
        partial: true,
        lead_ids: [graph.nodes[1].id],
        redirected_from: 'Eski başlık',
        excluded_redirects: 1,
      },
    })
  })
  await page.goto('/#/atlas')
  await expect(page.locator('.totals')).toContainText('600 bağlantı')
  await expect(page.locator('.description')).toContainText('Eski başlık')
  await expect(
    page.locator('.dot-node').filter({ hasText: 'İstanbul Büyükşehir Belediyesi' }),
  ).toHaveAccessibleName(/İstanbul Büyükşehir Belediyesi/)
  await accessible(page)
  await page.getByRole('button', { name: 'Liste', exact: true }).click()
  await expect(page.locator('.edge-check')).toHaveCount(0)
  await page.locator('summary').first().click()
  await expect(page.locator('.edge-check a')).toHaveCount(48)
  await expect(page.locator('.connection-list')).toContainText('ters yön bilinmiyor')
  await page.getByRole('button', { name: 'Filtreler' }).click()
  await page.getByLabel('Yalnızca giriş metnindeki komşular').check()
  await page.keyboard.press('Escape')
  await expect(page.locator('.list-row')).toHaveCount(1)
  await page.getByRole('button', { name: 'Grafik', exact: true }).click()
  await expect(page.locator('.dot-node')).toHaveCount(1)
  expect(reads).toBe(1)
})
