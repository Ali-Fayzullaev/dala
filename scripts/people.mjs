// Проверки «для людей»: вес, контраст, страница без движения и без WebGL, сбой загрузки. node scripts/people.mjs <папка> [--port 3101]
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import sharp from 'sharp'

const [dir = 'screenshots/tmp', ...rest] = process.argv.slice(2)
const url = `http://localhost:${rest.includes('--port') ? rest[rest.indexOf('--port') + 1] : 3101}/`
mkdirSync(dir, { recursive: true })
const gpu = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu']
const browser = await chromium.launch({ channel: 'chromium', args: gpu })
const DESK = { width: 1366, height: 768 }
const PHONE = { width: 390, height: 844 }
const jump = (page, p) => page.evaluate((k) => scrollTo(0, k * (document.documentElement.scrollHeight - innerHeight)), p / 100)

async function weight(size, name) {
  const page = await browser.newPage({ viewport: size, isMobile: size === PHONE, hasTouch: size === PHONE })
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Network.enable')
  let sum = 0
  const by = {}
  const names = {}
  cdp.on('Network.responseReceived', (e) => (names[e.requestId] = e.response.url))
  cdp.on('Network.loadingFinished', (e) => {
    sum += e.encodedDataLength
    const k = (names[e.requestId] ?? '').match(/\.(js|css|bin|webp|woff2|svg)/)?.[1] ?? 'html'
    by[k] = (by[k] ?? 0) + e.encodedDataLength
  })
  await page.goto(url)
  await page.waitForSelector('.stage[data-ready="true"]', { timeout: 45000 })
  const first = sum
  await page.waitForSelector('canvas[data-full]', { timeout: 45000, state: 'attached' })
  for (let p = 0; p <= 100; p += 10) {
    await jump(page, p)
    await page.waitForTimeout(150)
  }
  const mb = (v) => (v / 1048576).toFixed(2)
  console.log(`вес, ${name}: до живой сцены ${mb(first)} МБ, весь день ${mb(sum)} МБ`, Object.fromEntries(Object.entries(by).map(([k, v]) => [k, mb(v)])))
  await page.close()
}

/** Худший контраст: фон под текстом без текста, 97-й процентиль в сторону цвета букв. */
async function contrast(size, name) {
  const page = await browser.newPage({ viewport: size, isMobile: size === PHONE, hasTouch: size === PHONE })
  await page.goto(url)
  await page.waitForSelector('.stage[data-ready="true"]', { timeout: 45000 })
  await page.waitForTimeout(1600)
  const lin = (c) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  const lum = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
  const worst = {}
  for (const p of [0, 3, 8, 12, 16, 19, 22, 30, 32, 36, 40, 45, 49, 53, 56, 59, 62, 66, 69, 72, 76, 79, 84, 87, 91, 93, 96, 100]) {
    await jump(page, p)
    await page.waitForTimeout(1000)
    const boxes = await page.evaluate(() => {
      const seen = (el) => {
        for (let e = el; e; e = e.parentElement) if (getComputedStyle(e).visibility === 'hidden' || +getComputedStyle(e).opacity < 0.98) return false
        return true
      }
      return [...document.querySelectorAll('.stage :is(a, p, h2, strong, em, li span, .dawn span, .noon span, .night span, label, button)')]
        .filter((e) => !e.closest('.sr-only') && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && seen(e) && !e.matches('form button'))
        .map((e) => {
          const r = document.createRange()
          r.selectNodeContents(e)
          const b = r.getBoundingClientRect()
          return { t: e.textContent.trim().slice(0, 26), big: parseFloat(getComputedStyle(e).fontSize) >= 24, c: getComputedStyle(e).color.match(/\d+/g).map(Number), b: [b.x, b.y, b.width, b.height] }
        })
    })
    const tag = await page.addStyleTag({ content: '.stage > :not(.scene) *, .stage > p, .stage > footer {color: transparent !important; text-decoration-color: transparent !important}' })
    const { data, info } = await sharp(await page.screenshot({ type: 'png' })).removeAlpha().raw().toBuffer({ resolveWithObject: true })
    await tag.evaluate((e) => e.remove())
    for (const { t, big, c, b } of boxes) {
      const l = lum(...c)
      const all = []
      for (let y = Math.max(0, b[1] | 0); y < Math.min(info.height, b[1] + b[3]); y += 2)
        for (let x = Math.max(0, b[0] | 0); x < Math.min(info.width, b[0] + b[2]); x += 2) {
          const o = (y * info.width + x) * 3
          all.push(lum(data[o], data[o + 1], data[o + 2]))
        }
      if (!all.length) continue
      all.sort((a, z) => a - z)
      const bg = all[Math.floor(all.length * (l > 0.4 ? 0.97 : 0.03))]
      const k = (Math.max(l, bg) + 0.05) / (Math.min(l, bg) + 0.05)
      if (k < (big ? 3 : 4.5) && k < (worst[t]?.[0] ?? 99)) worst[t] = [k, p]
    }
  }
  const bad = Object.entries(worst).map(([t, [k, p]]) => `${t}: ${k.toFixed(1)} на ${p}%`)
  console.log(`контраст, ${name}:`, bad.length ? bad : 'везде достаточно')
  await page.close()
}

async function still(name, page) {
  const log = []
  page.on('request', (r) => /real\//.test(r.url()) && log.push(r.url()))
  await page.goto(url)
  await page.waitForSelector('.still', { timeout: 20000 })
  await page.waitForTimeout(700)
  const total = await page.evaluate(() => document.documentElement.scrollHeight)
  const h = page.viewportSize().height
  const n = Math.round(total / h)
  const parts = []
  for (let i = 0; i < n; i++) {
    await page.evaluate((y) => scrollTo(0, y), i * h)
    await page.waitForTimeout(350)
    parts.push(await page.screenshot({ type: 'jpeg', quality: 85 }))
  }
  const w = 480
  const imgs = await Promise.all(parts.map((b) => sharp(b).resize(name.includes('телефон') ? 240 : w).toBuffer({ resolveWithObject: true })))
  const cols = name.includes('телефон') ? 6 : 3
  const [iw, ih] = [imgs[0].info.width, imgs[0].info.height]
  await sharp({ create: { width: cols * (iw + 4), height: Math.ceil(n / cols) * (ih + 4), channels: 3, background: '#111' } })
    .composite(imgs.map((x, i) => ({ input: x.data, left: (i % cols) * (iw + 4), top: Math.floor(i / cols) * (ih + 4) })))
    .jpeg({ quality: 88 })
    .toFile(`${dir}/${name}.jpg`)
  console.log(`${name}: экранов ${n}, холстов ${await page.locator('canvas').count()}, файлов сцены запрошено ${log.length}, ширина ${await page.evaluate(() => document.documentElement.scrollWidth)}`)
}
async function calm() {
  await still('без-движения', await browser.newPage({ viewport: DESK, reducedMotion: 'reduce' }))
  await still('без-движения-телефон', await browser.newPage({ viewport: PHONE, reducedMotion: 'reduce', isMobile: true, hasTouch: true, deviceScaleFactor: 2 }))
}
async function noGl() {
  const b = await chromium.launch({ channel: 'chromium', args: ['--disable-3d-apis'] })
  await still('без-webgl', await b.newPage({ viewport: DESK }))
  await b.close()
}
async function failed() {
  const page = await browser.newPage({ viewport: DESK })
  await page.route('**/real/letters-a*', (r) => r.abort())
  await page.goto(url)
  await page.waitForSelector('main.still', { timeout: 20000 })
  await page.waitForTimeout(4000)
  console.log('файл сцены не загрузился: показаны', (await page.locator('main.still').count()) ? 'готовые кадры' : 'НЕ кадры')
  await page.close()
}
await Promise.all([weight(DESK, 'компьютер'), weight(PHONE, 'телефон'), calm(), noGl()])
await failed()
await Promise.all([contrast(DESK, 'компьютер'), contrast(PHONE, 'телефон')])
await browser.close()
