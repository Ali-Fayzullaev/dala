// Снимки по прогрессу дня: node scripts/shots.mjs <папка> <проценты p: 0,6,12 или 0-28:2> [--size 1366x768] [--port 3100] [--mouse 0.6,0.75] [--tabs 3] [--wait 600] [--bare без текста]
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
const shots = list.split(',').flatMap((s) => {
  const m = s.match(/^([\d.]+)-([\d.]+)(?::([\d.]+))?$/)
  if (!m) return [s]
  const [a, b, d] = [+m[1], +m[2], +(m[3] ?? 2)]
  return Array.from({ length: Math.floor((b - a) / d + 1e-6) + 1 }, (_, i) => String(+(a + i * d).toFixed(2)))
})
// вкладки делят список подряд идущими кусками: в каждой день листается вперёд
const tabs = Math.min(shots.length, Number(opt('--tabs', shots.length > 8 ? '3' : '1')))
const part = Math.ceil(shots.length / tabs)
await Promise.all(
  Array.from({ length: tabs }, (_, k) => shots.slice(k * part, (k + 1) * part)).map(async (mine, k) => {
    const page = await browser.newPage({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1 })
    const log = []
    page.on('console', (m) => ['error', 'warning'].includes(m.type()) && log.push(`${m.type()}: ${m.text().slice(0, 1500)}`))
    page.on('pageerror', (e) => log.push(`pageerror: ${e.message}`))
    await page.goto(`http://localhost:${opt('--port', '3100')}/`, { waitUntil: 'load' })
    await page.waitForSelector('.stage[data-ready="true"]', { timeout: 45000 }).catch(() => log.push('сцена не готова'))
    await page.evaluate(() => document.fonts.ready)
    if (rest.includes('--bare')) await page.addStyleTag({ content: 'body *:not(:has(canvas)):not(canvas){visibility:hidden!important} body *:has(canvas)::before, body *:has(canvas)::after{display:none!important}' })
    // весь день догружен
    await page.waitForSelector('canvas[data-full]', { timeout: 40000, state: 'attached' }).catch(() => log.push('день не догрузился'))
    await page.waitForTimeout(1200)
    if (mouse) await page.mouse.move(...mouse.split(',').map((k, i) => Number(k) * (i ? height : width)))
    for (const s of mine) {
      await page.evaluate((p) => {
        const end = Number(document.querySelector('.stage').dataset.pEnd)
        window.scrollTo(0, (p / end) * (document.documentElement.scrollHeight - innerHeight))
      }, Number(s) / 100)
      await page.waitForTimeout(Number(opt('--wait', '600')))
      await page.screenshot({ path: `${dir}/${s.replace(/^\d(?!\d)/, (d) => '0' + d)}.jpg`, quality: 90, type: 'jpeg' })
    }
    console.log(`вкладка ${k + 1}: ${log.length ? [...new Set(log)].join('\n') : 'консоль чистая'}`)
  }),
)
await browser.close()
console.log(`${((Date.now() - t0) / 1000).toFixed(0)} с`)
