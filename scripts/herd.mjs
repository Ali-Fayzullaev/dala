// Табун и цены на телефоне: быстрое листание и долгое чтение. node scripts/herd.mjs <папка> [--port 3200]
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
const [dir, ...rest] = process.argv.slice(2)
const port = rest.includes('--port') ? rest[rest.indexOf('--port') + 1] : '3200'
mkdirSync(dir, { recursive: true })
const b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu'] })
const page = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
await page.goto(`http://localhost:${port}/`)
await page.waitForSelector('.stage[data-ready="true"]', { timeout: 45000 })
await page.waitForSelector('canvas[data-full]', { timeout: 45000, state: 'attached' })
await page.waitForTimeout(1200)
/** Листаем от a до b за T мс и снимаем по пути. */
const move = (a, z, T) =>
  page.evaluate(([a, z, T]) => {
    const max = (document.documentElement.scrollHeight - innerHeight) / Number(document.querySelector('.stage').dataset.pEnd)
    const t0 = performance.now()
    const f = () => {
      const k = Math.min(1, (performance.now() - t0) / T)
      scrollTo(0, (a + (z - a) * k) * max)
      if (k < 1) requestAnimationFrame(f)
    }
    f()
  }, [a, z, T])
const shot = (n) => page.screenshot({ path: `${dir}/${n}.jpg`, type: 'jpeg', quality: 88 })
await move(0.48, 0.48, 1)
await page.waitForTimeout(1500)
await move(0.48, 0.63, 3500)
for (let i = 0; i < 6; i++) {
  await shot(`a${i}`)
  await page.waitForTimeout(450)
}
await move(0.48, 0.48, 1)
await page.waitForTimeout(2000)
await move(0.48, 0.56, 1500)
for (let i = 0; i < 3; i++) {
  await page.waitForTimeout(1500)
  await shot(`b${i}`)
}
await page.waitForTimeout(9000)
await shot('b3')
await move(0.56, 0.625, 3000)
for (let i = 4; i < 6; i++) {
  await page.waitForTimeout(1100)
  await shot(`b${i}`)
}
await b.close()
