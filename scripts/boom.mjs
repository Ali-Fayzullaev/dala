// Экран загрузки и вылет из юрты: node scripts/boom.mjs <файл.jpg> [--port 3200] [--size 1366x768] [--slow кбит/с]
import { chromium } from 'playwright'
import sharp from 'sharp'

const [out = 'screenshots/tmp/boom.jpg', ...rest] = process.argv.slice(2)
const opt = (n, d) => (rest.includes(n) ? rest[rest.indexOf(n) + 1] : d)
const [width, height] = opt('--size', '1366x768').split('x').map(Number)
const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu'] })
const mobile = width < 600
const page = await browser.newPage({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile })
const log = []
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && log.push(m.text().slice(0, 600)))
page.on('pageerror', (e) => log.push(e.message))
import('node:fs').then((f) => f.mkdirSync(out.replace(/[^/\\]*$/, '') || '.', { recursive: true }))
const cdp = await page.context().newCDPSession(page)
const slow = Number(opt('--slow', '6000'))
await cdp.send('Network.enable')
await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: (slow * 1000) / 8, uploadThroughput: 1e6 })
const shots = []
await page.goto(`http://localhost:${opt('--port', '3200')}/`, { waitUntil: 'commit' })
for (const want of [22, 62, 96]) {
  await page.waitForFunction((w) => window.dala || parseInt(document.querySelector('.loader output')?.textContent ?? '0') >= w, want, { timeout: 60000, polling: 16 })
  shots.push(await page.screenshot())
}
await page.waitForFunction(() => window.dala && !('live' in document.documentElement.dataset), null, { timeout: 60000 })
console.log('готово за', await page.evaluate(() => Math.round(performance.now())), 'мс')
for (const k of (opt('--k', '0.001,0.1,0.2,0.3,0.4,0.5,0.6,0.7,0.85')).split(',').map(Number)) {
  await page.evaluate((v) => window.dala.film.hold(v), k)
  await page.waitForTimeout(160)
  shots.push(await page.screenshot())
}
await page.evaluate(() => window.dala.film.hold(1))
await browser.close()
const cols = mobile ? 6 : 3
const w = mobile ? 300 : 640
const h = Math.round((w * height) / width)
const tiles = await Promise.all(shots.map((s) => sharp(s).resize(w, h).toBuffer()))
await sharp({ create: { width: w * cols, height: h * Math.ceil(tiles.length / cols), channels: 3, background: '#222' } })
  .composite(tiles.map((input, i) => ({ input, left: (i % cols) * w, top: Math.floor(i / cols) * h })))
  .jpeg({ quality: 88 })
  .toFile(out)
console.log(log.length ? [...new Set(log)].join('\n') : 'консоль чистая')
