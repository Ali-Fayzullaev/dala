// «Прожить день ещё раз»: node scripts/again.mjs <папка> [--port 3200] [--size 1366x768]
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
const [dir, ...rest] = process.argv.slice(2)
const opt = (n, d) => (rest.includes(n) ? rest[rest.indexOf(n) + 1] : d)
const [width, height] = opt('--size', '1366x768').split('x').map(Number)
mkdirSync(dir, { recursive: true })
const b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu'] })
const page = await b.newPage({ viewport: { width, height }, isMobile: width < 600, hasTouch: width < 600 })
const log = []
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && log.push(m.text().slice(0, 1200)))
page.on('pageerror', (e) => log.push(e.message))
await page.goto(`http://localhost:${opt('--port', '3200')}/`)
await page.waitForSelector('canvas[data-full]', { timeout: 60000, state: 'attached' })
await page.waitForSelector('.stage[data-ready="true"]', { timeout: 45000 })
await page.waitForTimeout(1200)
await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
await page.waitForSelector('.again', { timeout: 20000 })
await page.waitForTimeout(1500)
await page.click('.again')
await page.waitForTimeout(900)
for (const s of [2, 12, 24, 36, 50, 68, 80, 90, 95, 97, 100]) {
  const x = width * (0.1 + 0.008 * s)
  await page.mouse.move(x, height * 0.45)
  await page.mouse.down()
  await page.waitForTimeout(350)
  await page.screenshot({ path: `${dir}/r${s}.jpg`, type: 'jpeg', quality: 88 })
  await page.mouse.up()
}
await page.click('.close')
await page.waitForTimeout(1200)
await page.screenshot({ path: `${dir}/back.jpg`, type: 'jpeg', quality: 88 })
console.log([...new Set(log)].join('\n') || 'консоль чистая')
await b.close()
