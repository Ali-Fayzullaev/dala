// Снимки по прогрессу дня, стили снимаются параллельно:
// node scripts/shots.mjs <папка> <проценты p через запятую> [--v 1,2,3] [--size 1366x768] [--port 3100] [--mouse 0.6,0.75]
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'

const [dir = 'screenshots/tmp', list = '0,6,12,20,28', ...rest] = process.argv.slice(2)
const opt = (n, d) => (rest.includes(n) ? rest[rest.indexOf(n) + 1] : d)
const [width, height] = opt('--size', '1366x768').split('x').map(Number)
const mobile = width < 600
const mouse = opt('--mouse', '')

mkdirSync(dir, { recursive: true })
const t0 = Date.now()
const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu'] })
await Promise.all(
  opt('--v', '1,2,3').split(',').map(async (v) => {
    const page = await browser.newPage({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1 })
    const log = []
    page.on('console', (m) => ['error', 'warning'].includes(m.type()) && log.push(`${m.type()}: ${m.text().slice(0, 1500)}`))
    page.on('pageerror', (e) => log.push(`pageerror: ${e.message}`))
    await page.goto(`http://localhost:${opt('--port', '3100')}/?v=${v}`, { waitUntil: 'load' })
    await page.waitForSelector('.stage[data-ready="true"]', { timeout: 45000 }).catch(() => log.push('сцена не готова'))
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(1200)
    if (mouse) await page.mouse.move(...mouse.split(',').map((k, i) => Number(k) * (i ? height : width)))
    for (const s of list.split(',')) {
      await page.evaluate((p) => {
        const end = Number(document.querySelector('.stage').dataset.pEnd)
        window.scrollTo(0, (p / end) * (document.documentElement.scrollHeight - innerHeight))
      }, Number(s) / 100)
      await page.waitForTimeout(600)
      await page.screenshot({ path: `${dir}/v${v}-${s.padStart(2, '0')}.jpg`, quality: 90, type: 'jpeg' })
    }
    console.log(`v${v}: ${log.length ? [...new Set(log)].join('\n') : 'консоль чистая'}`)
  }),
)
await browser.close()
console.log(`${((Date.now() - t0) / 1000).toFixed(0)} с`)
