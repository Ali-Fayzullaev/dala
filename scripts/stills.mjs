// Готовые кадры для страницы без WebGL и картинка для соцсетей: node scripts/stills.mjs [--port 3100] [--only dawn]
// Снимается сама сцена без меню и текстов, поэтому после правок сцены кадры надо переснять.
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import sharp from 'sharp'

const i = process.argv.indexOf('--port')
const port = i > 0 ? process.argv[i + 1] : '3100'
const only = process.argv.includes('--only') && process.argv[process.argv.indexOf('--only') + 1]
const FRAMES = Object.fromEntries(Object.entries({ dawn: 0, morning: 20, day: 40, sunset: 58, night: 77, hearth: 97 }).filter(([k]) => !only || k === only))
const SIZES = [
  { tail: '', width: 1920, height: 1080, scale: 1, quality: 68 },
  { tail: '-tall', width: 390, height: 844, scale: 2, quality: 78 },
  { tail: 'og', width: 1200, height: 630, scale: 1 },
]
mkdirSync('public/stills', { recursive: true })
const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu'] })
for (const s of SIZES) {
  const page = await browser.newPage({ viewport: { width: s.width, height: s.height }, deviceScaleFactor: s.scale })
  await page.goto(`http://localhost:${port}/`, { waitUntil: 'load' })
  await page.waitForSelector('.stage[data-ready="true"]', { timeout: 45000 })
  await page.waitForSelector('canvas[data-full]', { timeout: 45000, state: 'attached' })
  await page.addStyleTag({ content: '.stage > :not(.scene){visibility:hidden!important} .stage > :not(.scene) *{visibility:hidden!important} .stage::before,.stage::after{display:none!important} nextjs-portal{display:none}' })
  const go = async (p) => {
    await page.evaluate((k) => scrollTo(0, (k / Number(document.querySelector('.stage').dataset.pEnd)) * (document.documentElement.scrollHeight - innerHeight)), p / 100)
    await page.waitForTimeout(2600)
    return page.screenshot({ type: 'png' })
  }
  if (s.tail === 'og') await sharp(await go(3)).jpeg({ quality: 88, mozjpeg: true }).toFile('src/app/opengraph-image.jpg')
  else
    for (const [name, p] of Object.entries(FRAMES)) {
      const out = await sharp(await go(p)).webp({ quality: s.quality, effort: 6 }).toFile(`public/stills/${name}${s.tail}.webp`)
      console.log(`${name}${s.tail}: ${(out.size / 1024).toFixed(0)} КБ`)
    }
  await page.close()
}
await browser.close()
