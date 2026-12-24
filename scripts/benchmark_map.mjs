// Run against a local built app with the verified snapshot enabled. No provider traffic.
import { chromium } from '@playwright/test'

const port = Number(process.argv[2] || 8000)
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid loopback port')
const origin = 'http://127.0.0.1:' + port
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined })
const median = (values) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)]
try {
  for (const [width, height] of [
    [1440, 940],
    [390, 844],
  ]) {
    const measurements = []
    for (let i = 0; i < 5; i++) {
      const context = await browser.newContext({
        viewport: { width, height },
        reducedMotion: 'reduce',
      })
      const page = await context.newPage()
      await page.route('**/*', (route) => {
        const url = new URL(route.request().url())
        if (
          url.origin !== origin ||
          (url.pathname.startsWith('/api/') &&
            !['/api/network', '/api/network/tiles'].includes(url.pathname))
        )
          return route.abort()
        return route.continue()
      })
      await page.addInitScript(() => {
        const observer = new MutationObserver(() => {
          const world = document.querySelector('.world')
          if (!document.querySelector('.net-grid') || (world && world.dataset.ready !== 'true'))
            return
          observer.disconnect()
          requestAnimationFrame(() =>
            requestAnimationFrame(() => {
              window.measured = {
                ready: performance.now(),
                heap: performance.memory?.usedJSHeapSize,
                transfer: performance
                  .getEntriesByType('resource')
                  .reduce((n, r) => n + r.transferSize, 0),
                reads: performance
                  .getEntriesByType('resource')
                  .filter((r) => r.initiatorType === 'fetch').length,
              }
            }),
          )
        })
        observer.observe(document, { subtree: true, childList: true, attributes: true })
      })
      await page.goto(origin + '/#/network')
      await page.waitForFunction(() => window.measured, undefined, { timeout: 10000 })
      const stats = await page.evaluate(() => window.measured)
      const map = page.locator('.world>canvas:first-child,.network-map>svg')
      if (!(await map.count())) await page.locator('.net-switch button').first().click()
      const timing = await map.evaluate(async (el) => {
        const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
        const times = []
        for (let i = 0; i < 32; i++) {
          const start = performance.now()
          el.dispatchEvent(
            new KeyboardEvent('keydown', {
              key: i % 2 ? 'ArrowLeft' : 'ArrowRight',
              bubbles: true,
              cancelable: true,
            }),
          )
          await frame()
          await frame()
          if (i >= 2) times.push(performance.now() - start)
        }
        return times.sort((a, b) => a - b)[28]
      })
      measurements.push({ ...stats, panP95: timing })
      await context.close()
    }
    console.log(
      width,
      Object.fromEntries(
        Object.keys(measurements[0]).map((k) => [k, median(measurements.map((r) => r[k]))]),
      ),
    )
  }
} finally {
  await browser.close()
}
