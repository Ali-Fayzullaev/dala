// Где рвётся прокрутка: node scripts/hitch.mjs [--port 3101] [--from 0] [--to 100] [--t 9000]
import { chromium } from 'playwright'

const rest = process.argv.slice(2)
const opt = (n, d) => (rest.includes(n) ? rest[rest.indexOf(n) + 1] : d)
const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu'] })
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
await page.goto(`http://localhost:${opt('--port', '3101')}/`, { waitUntil: 'load' })
await page.waitForSelector('.stage[data-ready="true"]', { timeout: 45000 })
  if (!rest.includes('--rush')) await page.waitForSelector('canvas[data-full]', { timeout: 45000, state: 'attached' })
await page.waitForTimeout(1000)
const slow = await page.evaluate(
  async ([T, from, to]) => {
    const max = document.documentElement.scrollHeight - innerHeight
    const run = async () => {
      const out = []
      scrollTo(0, (from / 100) * max)
      await new Promise((r) => setTimeout(r, 1200))
      const t0 = performance.now()
      let last = t0
      for (;;) {
        const t = await new Promise(requestAnimationFrame)
        const k = (t - t0) / T
        if (t - last > 34) out.push(`${(from + (to - from) * k).toFixed(1)}%: ${Math.round(t - last)} мс`)
        last = t
        if (k >= 1) return out
        scrollTo(0, ((from + (to - from) * Math.max(0, k)) / 100) * max)
      }
    }
    return { первый: await run(), второй: await run() }
  },
  [Number(opt('--t', '9000')), Number(opt('--from', '0')), Number(opt('--to', '100'))],
)
console.log(JSON.stringify(slow, null, 1))
await browser.close()
