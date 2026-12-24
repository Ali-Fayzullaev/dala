// Экран загрузки в натуральную величину: node scripts/loader.mjs <файл.jpg> [ширинаxвысота] [порт]
import { chromium } from 'playwright'
const [out, size = '1366x768', port = '3200'] = process.argv.slice(2)
const [width, height] = size.split('x').map(Number)
const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width, height } })
const cdp = await page.context().newCDPSession(page)
await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 20, downloadThroughput: 5e5, uploadThroughput: 5e5 })
await page.goto(`http://localhost:${port}/`, { waitUntil: 'commit' })
await page.waitForFunction(() => parseInt(document.querySelector('.loader output')?.textContent ?? '0') >= 60, null, { timeout: 60000 })
await page.screenshot({ path: out, type: 'jpeg', quality: 90 })
console.log(await page.evaluate(() => JSON.stringify([document.querySelector('.loader output').textContent, document.querySelector('.loader output').getBoundingClientRect()])))
await browser.close()
