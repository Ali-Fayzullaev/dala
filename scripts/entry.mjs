// Вход на сайт: вес до рассвета, пропуск вылета, сбой, зависший интернет, меньше движения, телефон, 4G. node scripts/entry.mjs [--port 3200]
import { chromium } from 'playwright'

const rest = process.argv.slice(2)
const url = `http://localhost:${rest.includes('--port') ? rest[rest.indexOf('--port') + 1] : 3200}/`
const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu'] })
const DESK = { viewport: { width: 1366, height: 768 } }
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
const mb = (v) => (v / 1048576).toFixed(2)
const lifted = (page, timeout = 45000) => page.waitForFunction(() => document.querySelector('.loader') !== undefined && !('live' in document.documentElement.dataset) && document.readyState !== 'loading', null, { timeout })
const now = (page) => page.evaluate(() => Math.round(performance.now()))
const state = (page) => page.evaluate(() => ({ still: !!document.querySelector('.still')?.checkVisibility(), stage: !!document.querySelector('.stage canvas'), text: !!document.querySelector('.still h2, .still h1')?.checkVisibility() }))

async function open(ctx, kbps) {
  const context = await browser.newContext(ctx)
  const page = await context.newPage()
  const cdp = await context.newCDPSession(page)
  await cdp.send('Network.enable')
  const net = { sum: 0, first: 0 }
  cdp.on('Network.loadingFinished', (e) => (net.sum += e.encodedDataLength))
  if (kbps) await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 60, downloadThroughput: kbps * 125, uploadThroughput: 1e6 })
  return { page, net, close: () => context.close() }
}
const live = async (name, ctx, kbps) => {
  const o = await open(ctx, kbps)
  await o.page.goto(url, { waitUntil: 'commit' })
  await o.page.waitForFunction(() => window.dala && !('live' in document.documentElement.dataset), null, { timeout: 45000 })
  const t = await now(o.page)
  const first = o.net.sum
  await o.page.waitForSelector('.stage[data-ready="true"]')
  console.log(`${name}: линия дорисована за ${t} мс, скачано ${mb(first)} МБ, рассвет открыт за ${await now(o.page)} мс`)
  await o.close()
}
const skip = async () => {
  const o = await open(DESK)
  await o.page.goto(url)
  await o.page.waitForFunction(() => window.dala && !('live' in document.documentElement.dataset))
  const a = await now(o.page)
  await o.page.mouse.wheel(0, 120)
  await o.page.waitForSelector('.stage[data-ready="true"]')
  console.log(`пропуск колесом: ${(await now(o.page)) - a} мс вместо 2700`)
  await o.close()
}
const fail = async () => {
  const o = await open(DESK)
  await o.page.route('**/real/letters-a*', (r) => r.abort())
  await o.page.goto(url)
  await lifted(o.page)
  await o.page.waitForTimeout(500)
  console.log('сбой файла:', await now(o.page), 'мс', JSON.stringify(await state(o.page)))
  await o.close()
}
const hang = async (what, name) => {
  const o = await open(DESK)
  await o.page.route(what, () => {})
  await o.page.goto(url, { waitUntil: 'commit' })
  await lifted(o.page)
  const t = await now(o.page)
  await o.page.waitForTimeout(500)
  console.log(`${name}: ${t} мс`, JSON.stringify(await state(o.page)))
  await o.close()
}
const calm = async () => {
  const o = await open({ ...DESK, reducedMotion: 'reduce' })
  await o.page.goto(url)
  await o.page.waitForTimeout(1500)
  console.log('меньше движения:', JSON.stringify(await state(o.page)), await o.page.evaluate(() => `экран загрузки виден: ${document.querySelector('.loader')?.checkVisibility() ?? false}`), mb(o.net.sum), 'МБ')
  await o.close()
}
// по очереди то, где важно время; ожидания вместе
await live('компьютер', DESK)
await live('телефон', PHONE)
await live('компьютер, 10 Мбит/с', DESK, 10000)
await live('телефон, 4 Мбит/с', PHONE, 4000)
const all = await Promise.allSettled([skip(), fail(), hang('**/real/letters-a*', 'файл завис'), hang('**/_next/static/**/*.js', 'код завис'), calm()])
all.forEach((r) => r.status === 'rejected' && console.log('ОШИБКА', r.reason.message.split('\n')[0]))
await browser.close()
