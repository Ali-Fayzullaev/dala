// Проверка концовки: форма, сообщение, «Прожить день ещё раз». node scripts/finale.mjs <папка> [--size 1366x768] [--port 3100]
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'

const [dir = 'screenshots/tmp', ...rest] = process.argv.slice(2)
const opt = (n, d) => (rest.includes(n) ? rest[rest.indexOf(n) + 1] : d)
const [width, height] = opt('--size', '1366x768').split('x').map(Number)
const mobile = width < 600
mkdirSync(dir, { recursive: true })
const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu'] })
const page = await browser.newPage({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1 })
const log = []
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !m.text().includes('THREE.Clock') && log.push(m.text().slice(0, 600)))
page.on('pageerror', (e) => log.push(e.message))
const sent = []
page.on('request', (r) => r.method() !== 'GET' && sent.push(r.url()))
await page.goto(`http://localhost:${opt('--port', '3100')}/`, { waitUntil: 'load' })
await page.waitForSelector('.stage[data-ready="true"]', { timeout: 45000 })
const shot = (n) => page.screenshot({ path: `${dir}/${n}.jpg`, type: 'jpeg', quality: 90 })
// клавиатурой: Tab до «Забронировать» в меню и Enter
for (let i = 0; i < 12; i++) {
  await page.keyboard.press('Tab')
  if ((await page.evaluate(() => document.activeElement?.getAttribute('href'))) === '#book') break
}
await page.keyboard.press('Enter')
await page.waitForTimeout(4600)
console.log('p после меню:', await page.evaluate(() => (scrollY / (document.documentElement.scrollHeight - innerHeight)).toFixed(3)))
await shot('форма')
await page.click('form button')
await page.waitForTimeout(200)
console.log('ошибки:', await page.locator('.error').allTextContents(), 'фокус:', await page.evaluate(() => document.activeElement?.id))
await shot('ошибки')
const again = page.locator('.again')
await again.click()
await page.waitForTimeout(1500)
const at = (s) => [width * (0.1 + 0.8 * s), height * 0.4]
for (const s of [0.02, 0.12, 0.3, 0.5, 0.74, 0.88, 0.95, 1]) {
  await page.mouse.move(...at(s))
  await page.mouse.down()
  await page.mouse.move(...at(s), { steps: 2 })
  await page.mouse.up()
  await page.waitForTimeout(450)
  await shot(`день-${String(Math.round(s * 100)).padStart(3, '0')}`)
}
await page.keyboard.press('Escape')
await page.waitForTimeout(1300)
await page.fill('#f-name', 'Проверка')
const d = new Date(Date.now() + 864e5 * 9).toISOString().slice(0, 10)
await page.fill('#f-date', d)
await page.click('form button')
await page.waitForTimeout(400)
console.log('итог:', await page.locator('.done').textContent(), '| ушло запросов не GET:', sent.length)
await shot('итог')
console.log('ширина страницы:', await page.evaluate(() => document.documentElement.scrollWidth), 'из', width)
console.log(log.length ? log.join('\n') : 'консоль чистая')
await browser.close()
