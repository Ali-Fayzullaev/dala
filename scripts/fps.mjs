// FPS во время прокрутки: node scripts/fps.mjs [--size 1366x768] [--port 3101] [--uncapped] [--t 7000] [--from 0] [--to 100]
import { chromium } from 'playwright'

const rest = process.argv.slice(2)
const opt = (n, d) => (rest.includes(n) ? rest[rest.indexOf(n) + 1] : d)
const [width, height] = opt('--size', '1366x768').split('x').map(Number)
const uncapped = rest.includes('--uncapped')
const args = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu']
if (uncapped) args.push('--disable-gpu-vsync', '--disable-frame-rate-limit')
const browser = await chromium.launch({ channel: 'chromium', args })
{
  const page = await browser.newPage({ viewport: { width, height } })
  // самая длинная пауза главного потока за время загрузки
  await page.addInitScript(() => {
    window.__long = []
    new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__long.push(Math.round(e.duration)))).observe({ type: 'longtask', buffered: true })
  })
  await page.goto(`http://localhost:${opt('--port', '3101')}/`, { waitUntil: 'load' })
  await page.waitForSelector('.stage[data-ready="true"]', { timeout: 45000 })
  if (!rest.includes('--rush')) await page.waitForSelector('canvas[data-full]', { timeout: 45000, state: 'attached' })
  const readyMs = await page.evaluate(() => Math.round(performance.now()))
  const pauses = await page.evaluate(() => window.__long.filter((x) => x > 80).sort((a, b) => b - a).slice(0, 6))
  const r = await page.evaluate(
    async ([sync, T, from, to]) => {
      // без vsync rAF обгоняет видеокарту: чтение пикселя заставляет дорисовать кадр
      const c = document.querySelector('canvas')
      const gl = c.getContext('webgl2')
      const px = new Uint8Array(4)
      const max = document.documentElement.scrollHeight - innerHeight
      const zones = [[], [], [], []]
      const all = []
      // ждём, пока видеокарта дорисует накопленное, и считаем это отдельно
      const s0 = performance.now()
      for (let i = 0; i < 30; i++) {
        await new Promise(requestAnimationFrame)
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
      }
      const settleMs = Math.round(performance.now() - s0)
      const t0 = performance.now()
      let last = t0
      await new Promise((done) => {
        const f = () => {
          if (sync) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
          const t = performance.now()
          const k = Math.min(1, (t - t0) / T)
          all.push(t - last)
          zones[Math.min(3, Math.floor(k * 4))].push(t - last)
          last = t
          scrollTo(0, (from + (to - from) * k) * max)
          if (k < 1) requestAnimationFrame(f)
          else done()
        }
        requestAnimationFrame(f)
      })
      const fps = (a) => Math.round((a.length * 1000) / a.reduce((s, x) => s + x, 0))
      const s = [...all].sort((a, b) => a - b)
      return {
        gpu: gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL).slice(0, 60),
        settleMs,
        canvas: `${c.width}x${c.height}`,
        fps: fps(all),
        zones: zones.map(fps).join(' / '),
        p95ms: +s[Math.floor(s.length * 0.95)].toFixed(1),
        worstMs: +s.at(-1).toFixed(1),
      }
    },
    [uncapped, Number(opt('--t', '7000')), Number(opt('--from', '0')) / 100, Number(opt('--to', '100')) / 100],
  )
  console.log(`готово за ${readyMs} мс, паузы: ${pauses.join(', ') || 'нет'}`, JSON.stringify(r))
  await page.close()
}
await browser.close()
