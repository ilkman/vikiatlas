import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import type { Change, Sample } from '../frontend/src/radarData'

// Synthetic examples, including times, IDs and revision text.
const time = (s: number) => new Date(Date.UTC(2026, 0, 10, 9, 15, s)).toISOString()
const titles = [
  'İzmir',
  'Iğdır',
  'İzmir',
  'Ay tutulması',
  'Ankara',
  'Gökçeada',
  'Beyşehir Gölü',
  'Kutup yıldızı',
]
function row(id: number, title: string, seconds: number): Change {
  return {
    rcid: id,
    ns: 0,
    title,
    page: id === 3 ? 1 : id,
    kind: 'edit',
    timestamp: time(seconds),
    bot: false,
    minor: false,
    redirect: false,
    revision: 100 + id,
    parent: 90 + id,
    log: null,
    before: 1000,
    after: 1246,
  }
}
const events: Change[] = titles.map((title, i) => row(i + 1, title, -i * 33))
events[1] = { ...events[1], kind: 'new', parent: null, before: 0 }
events[2] = { ...events[2], bot: true, minor: true, after: 987 }
events[4] = { ...events[4], minor: true, after: 1004 }
events.push({
  ...row(9, 'Göl', -300),
  kind: 'move',
  log: 88,
  minor: null,
  redirect: null,
  before: null,
  after: null,
  revision: null,
  parent: null,
})
events.push({ ...row(10, 'Tartışma:İzmir', -350), ns: 1 })
const sample = (s = 0, items = events): Sample => ({
  project: 'trwiki',
  items,
  start: time(s - 900),
  end: time(s),
  fetched_at: time(s),
  partial: false,
})
const preview = {
  project: 'trwiki',
  rcid: 1,
  revision: 101,
  parent: 91,
  timestamp: time(0),
  fetched_at: time(0),
  previous_at: time(-600),
  comment: 'Örnek düzenleme',
  removed: 'Ege Bölgesi',
  added: 'Ege Bölgesi’nde',
}

async function accessible(page: Page) {
  const check = await new AxeBuilder({ page }).analyze()
  expect(check.violations.map((v) => [v.id, v.nodes[0].target, v.nodes[0].failureSummary])).toEqual(
    [],
  )
}
test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date(time(-5)) })
  await page.clock.pauseAt(new Date(time(1)))
  await page.route('**/api/**', (route) => route.fulfill({ status: 503 }))
  await page.route('**/api/radar', (route) => route.fulfill({ json: sample() }))
  await page.route('**/api/radar/revision?*', (route) => route.fulfill({ json: preview }))
})

test('localized queues, keyboard inspection, exact links, filters and Back', async ({ page }) => {
  await page.clock.resume()
  const requests: string[] = []
  page.on('request', (req) => requests.push(req.url()))
  await page.goto('/#/radar')
  const rows = page.locator('.change-row')
  await expect(rows).toHaveCount(8)
  await rows.first().getByRole('button').press('Enter')
  await expect(page.locator('.inspection')).toContainText('Örnek düzenleme')
  await expect(rows.first().locator('a')).toHaveAttribute('href', /oldid=91&diff=101$/)
  await expect(page.locator('.record-links a').first()).toHaveAttribute('href', /oldid=91$/)
  await accessible(page)
  await page.getByLabel('Başlıkta ara').fill('izmir')
  await expect(rows).toHaveCount(2)
  await page.getByLabel('Bot durumu').selectOption('true')
  await expect(rows).toHaveCount(1)
  await page.getByLabel('Küçük değişiklik işareti').selectOption('false')
  await expect(page.locator('.radar-empty')).toBeVisible()
  await page.getByRole('button', { name: /Günlük kayıtları/ }).click()
  await expect(rows.locator('a')).toHaveAttribute('href', /Special:Log&logid=88$/)
  await expect(page.getByLabel('Küçük değişiklik işareti')).toBeDisabled()
  await page.getByRole('button', { name: /Yeni maddeler/ }).click()
  await expect(rows.locator('a')).toHaveAttribute('href', /oldid=102$/)
  await page.getByLabel('Ad alanı').selectOption('1')
  await page.getByLabel('Olay türü').selectOption('edit')
  await expect(rows).toContainText('Tartışma:İzmir')
  await page.getByLabel('Zaman aralığı').selectOption('5')
  await expect(rows).toHaveCount(0)
  await page.getByRole('button', { name: /Tekrar değişenler/ }).click()
  await expect(rows).toHaveCount(2)
  expect(requests.filter((url) => url.includes('/api/'))).toHaveLength(2)
  expect(requests.every((url) => new URL(url).origin === 'http://127.0.0.1:8181')).toBe(true)
  await page.locator('nav').getByText('Katkı merkezi').click()
  await expect(page.locator('.radar')).toHaveCount(0)
  await page.goBack()
  await expect(rows).toHaveCount(2)
  await page.getByRole('button', { name: /Arayüz dili/ }).click()
  await page.getByText('English', { exact: true }).click()
  await page.getByRole('button', { name: 'Dark theme' }).click()
  await expect(page.getByRole('heading', { name: 'Repeated changes' })).toBeVisible()
  for (const width of [1280, 1024, 921, 810, 720, 390, 320]) {
    await page.setViewportSize({ width, height: 820 })
    expect(
      await page.evaluate(() =>
        ['header', 'main', 'footer'].map((s) => {
          const el = document.querySelector(s)!
          return el.scrollWidth - el.clientWidth
        }),
      ),
    ).toEqual([0, 0, 0])
  }
  await accessible(page)
  await page.getByRole('button', { name: 'Filters', exact: true }).click()
  await expect(page.getByLabel('Search titles')).toBeVisible()
  expect(await page.locator('main').evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
  await page.getByRole('button', { name: /Interface language/ }).click()
  await page.getByText('Türkçe', { exact: true }).click()
  await expect(page.getByLabel('Başlıkta ara')).toBeVisible()
})

test('disconnect, Retry-After, gap warning, pending rows, pause and expiration', async ({
  page,
}) => {
  let calls = 0
  await page.route('**/api/radar', (route) => {
    calls++
    if (calls === 1) return route.fulfill({ json: sample() })
    if (calls === 2) return route.abort()
    if (calls === 3) return route.fulfill({ status: 429, headers: { 'Retry-After': '30' } })
    return route.fulfill({
      json: { ...sample(55, [row(13, 'Bursa', 53), ...events]), partial: true },
    })
  })
  await page.goto('/#/radar')
  const rows = page.locator('.change-row')
  await expect(rows).toHaveCount(8)
  await rows.first().getByRole('button').click()
  await expect(page.locator('.inspection')).toContainText('Örnek düzenleme')
  await page.clock.fastForward(20000)
  await expect(page.getByRole('alert')).toContainText('Bağlantı kesildi')
  await page.clock.fastForward(5000)
  await expect(page.getByRole('alert')).toContainText('İstek sınırı')
  await page.clock.fastForward(29000)
  expect(calls).toBe(3)
  await expect(page.locator('.monitor')).toContainText('güncel değil')
  await expect(page.locator('.inspection')).toContainText('süresi doldu')
  await page.clock.fastForward(1000)
  await expect(page.getByText('1 yeni kayıt göster')).toBeVisible()
  await expect(rows.first()).toContainText('İzmir')
  await expect(page.getByText(/Kısmi örneklem/)).toBeVisible()
  await expect(page.getByText(/kayıtlar eksik olabilir/)).toBeVisible()
  await page.getByText('1 yeni kayıt göster').click()
  await expect(rows.first()).toContainText('Bursa')
  await page.getByText('Duraklat', { exact: true }).click()
  await page.clock.fastForward(130000)
  expect(calls).toBe(4)
  await expect(rows).toHaveCount(0)
  await page.getByText('Sürdür', { exact: true }).click()
  await expect.poll(() => calls).toBe(5)
})

test('unsafe text stays inert, missing records retire, pages grow on demand', async ({ page }) => {
  const attack = '<img src=x onerror=alert(1)>'
  const items = Array.from({ length: 50 }, (_, i) => row(i + 1, i ? 'Iğdır' : attack, -i))
  let attempt = 0
  await page.route('**/api/radar', (route) =>
    route.fulfill({ json: sample(attempt++ ? 20 : 0, attempt === 1 ? items : items.slice(1)) }),
  )
  await page.route('**/api/radar/revision?*', (route) =>
    route.fulfill({ json: { ...preview, comment: attack, added: attack } }),
  )
  await page.goto('/#/radar')
  await expect(page.locator('.change-row')).toHaveCount(25)
  await page.locator('.radar-more').click()
  await expect(page.locator('.change-row')).toHaveCount(50)
  await page.locator('.change-row button').first().click()
  await expect(page.locator('.inspection pre').last()).toHaveText(attack)
  await expect(page.locator('main img')).toHaveCount(0)
  await page.clock.fastForward(20000)
  await expect(page.locator('.change-row')).toHaveCount(49)
  await expect(page.locator('main')).not.toContainText(attack)
})
