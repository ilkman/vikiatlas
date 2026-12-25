import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const article = {
  project: 'trwiki',
  id: 10,
  title: 'Iğdır',
  revision: 101,
  item: 'Q10',
  timestamp: '2026-02-01T10:00:00Z',
  redirected_from: 'Eski',
  partial: false,
  tags: ['Kaynak belirt'],
  clipped: ['links'],
  categories: ['Kategori:Örnek'],
  images: ['Dosya:Örnek.svg'],
  links: ['İzmir', 'Eski'],
  markers: [{ template: 'Kaynak belirt', spelling: 'Kb', section: 1 }],
  ref_count: 3,
  section_count: 1,
  sections: [
    { title: '', level: 1, refs: 1 },
    { title: '<img src=x>', level: 2, refs: 2 },
  ],
  references: [
    {
      section: 0,
      template: 'Web kaynağı',
      title: '<script>test</script>',
      doi: '10.1234/abc',
      archive: true,
    },
    { section: 1, call: true, reuse: 1 },
    { section: 1, template: 'Kitap kaynağı', missing_title: true },
  ],
}
test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', (route) => {
    const url = new URL(route.request().url())
    const fetched_at = new Date().toISOString()
    const source = { ...article, fetched_at }
    if (url.pathname === '/api/article') {
      const related = url.searchParams.get('title') === 'İzmir'
      return route.fulfill({ json: related ? { ...source, title: 'İzmir', id: 22 } : source })
    }
    if (url.pathname === '/api/article/compare') {
      const edition = url.searchParams.get('edition')
      const other = {
        ...source,
        project: edition,
        tags: [],
        markers: [],
        title: 'Example',
        sections: [{ ...article.sections[0], refs: 4 }, article.sections[1]],
        ref_count: 6,
        references: [...article.references, ...article.references],
      }
      return route.fulfill({
        json: {
          project: 'trwiki',
          title: source.title,
          item: edition === 'dewiki' ? 'Q11' : source.item,
          revision: 405,
          edition,
          other,
          commons: null,
          images: ['Örnek.svg'],
          images_at: fetched_at,
          sitelink: other.title,
          fetched_at,
        },
      })
    }
    return route.abort()
  })
})

test('source identity, keyboard evidence review, explicit related reads and comparison join', async ({
  page,
}) => {
  const requests: string[] = []
  page.on('request', (req) => requests.push(req.url()))
  await page.goto('/#/health?title=Eski&id=10')
  await expect(page.locator('.finding')).toContainText('Kb')
  await expect(page.locator('.paper img,.paper script')).toHaveCount(0)
  await page.locator('.finding summary').press('Enter')
  await expect(page.locator('.finding details a')).toHaveAttribute('href', /oldid=101/)
  await page.locator('.review-link').press('Enter')
  await expect(page.locator('.paper-tabs button').nth(1)).toBeFocused()
  await expect(page.locator('.ref-row')).toHaveCount(1)
  await page.locator('.ref-filters button').first().press('Enter')
  await expect(page.locator('.ref-row')).toHaveCount(3)
  await expect(page.locator('.ref-row').nth(1)).toContainText('<script>test</script>')
  await page.locator('.related summary').click()
  await page.locator('.related select').selectOption('Eski')
  expect(requests.filter((u) => u.includes('/api/'))).toHaveLength(1)
  await page.locator('.related button').click()
  await expect(page.locator('.related')).toContainText('aynı madde')
  await page.locator('.related select').selectOption('İzmir')
  await page.locator('.related button').click()
  await expect(page.locator('.pair')).toContainText('İzmir #1')
  await page.locator('.paper-tabs button').last().click()
  await page.getByRole('button', { name: 'İngilizce' }).click()
  await expect(page.locator('.editions')).toContainText('enwiki')
  const bars = await page
    .locator('.editions .outline-chart div:first-child i')
    .evaluateAll((nodes) => nodes.map((n) => (n as HTMLElement).style.width))
  expect(bars).toEqual(['25%', '100%'])
  await expect(page.locator('a[href$="#P18"]')).toBeVisible()
  await page.getByRole('button', { name: 'Almanca' }).click()
  await expect(page.locator('.editions')).toHaveCount(0)
  await expect(page.locator('.paper [role=status]')).toBeVisible()
  expect(requests.every((u) => new URL(u).origin === new URL(page.url()).origin)).toBeTruthy()
  await page.goto('/#/health?title=Eski&id=11')
  await expect(page.getByRole('alert')).toContainText('kimliği')
  await expect(page.locator('.finding')).toHaveCount(0)
})
test('expiry removes evidence and stale tasks; a failed refresh does not resurrect them', async ({
  page,
}) => {
  await page.clock.install()
  await page.goto('/#/health')
  await expect(page.locator('.finding')).toHaveCount(1)
  await page.clock.fastForward(121000)
  await expect(page.locator('.finding')).toHaveCount(0)
  await page.route('**/api/article?*', (route) =>
    route.fulfill({ status: 503, json: { error: 'busy' } }),
  )
  await page.locator('main [role=status] button').click()
  await expect(page.locator('main [role=status]')).toContainText('İstek sınırına')
  await expect(page.locator('.finding')).toHaveCount(0)
})
test('narrow Turkish and English reflow, language controls and dark reference list', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 780 })
  await page.goto('/#/health')
  await expect(page.locator('.finding')).toBeVisible()
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await page.getByRole('button', { name: 'Koyu tema' }).click()
  await page.getByRole('button', { name: /Arayüz dili/ }).press('Enter')
  await page.getByRole('button', { name: 'English' }).click()
  await page.getByRole('button', { name: 'References', exact: true }).click()
  await expect(page.locator('.ref-row')).toHaveCount(3)
  expect(
    await page
      .locator('header,nav,main,footer')
      .evaluateAll((nodes) => nodes.map((n) => n.scrollWidth - n.clientWidth)),
  ).toEqual([0, 0, 0, 0])
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
})
