// Долгие задачи от открытия до полной догрузки: node scripts/long.mjs [--port 3200] [--runs 5]
import { chromium } from 'playwright'
const rest = process.argv.slice(2)
const opt = (n, d) => (rest.includes(n) ? rest[rest.indexOf(n) + 1] : d)
for (let i = 0; i < Number(opt('--runs', '5')); i++) {
  const b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu'] })
  const page = await b.newPage({ viewport: { width: 1366, height: 768 } })
  await page.addInitScript(() => {
    window.__long = []
    new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__long.push([Math.round(e.startTime), Math.round(e.duration)]))).observe({ type: 'longtask', buffered: true })
  })
  await page.goto(`http://localhost:${opt('--port', '3200')}/`)
  await page.waitForSelector('.stage[data-ready="true"]', { timeout: 45000 })
  const ready = await page.evaluate(() => Math.round(performance.now()))
  await page.waitForSelector('canvas[data-full]', { timeout: 45000, state: 'attached' })
  const [full, long] = await page.evaluate(() => [Math.round(performance.now()), window.__long.filter((x) => x[1] > 80)])
  console.log(`открыт ${ready}, весь день ${full}; паузы: ${long.map(([t, d]) => `${t}:${d}`).join(' ')}`)
  await b.close()
}
