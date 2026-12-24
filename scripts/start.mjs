// Как проходит старт: node scripts/start.mjs [--port 3101] [--runs 5] [--sec 7] [--cpu 1] [--size 1366x768] [--jam 5]
// --jam N: первые N секунд рядом работает второй браузер с той же сценой, как посторонняя нагрузка
// Каждый запуск — новый браузер. Прокрутка начинается сразу после готовности, как у нетерпеливого человека.
import { chromium } from 'playwright'

const rest = process.argv.slice(2)
const opt = (n, d) => (rest.includes(n) ? rest[rest.indexOf(n) + 1] : d)
const [width, height] = opt('--size', '1366x768').split('x').map(Number)
const sec = Number(opt('--sec', '7'))
const jam = Number(opt('--jam', '0'))
const flags = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu']
/** Посторонняя нагрузка: та же сцена в 4K без ограничения кадров. */
async function noise() {
  const b = await chromium.launch({ channel: 'chromium', args: [...flags, '--disable-gpu-vsync', '--disable-frame-rate-limit'] })
  const p = await b.newPage({ viewport: { width: 3840, height: 2160 } })
  await p.goto(`http://localhost:${opt('--port', '3101')}/`)
  await p.waitForSelector('.stage[data-ready="true"]', { timeout: 60000 })
  return b
}
for (let r = 1; r <= Number(opt('--runs', '5')); r++) {
  const browser = await chromium.launch({ channel: 'chromium', args: flags })
  const page = await browser.newPage({ viewport: { width, height } })
  if (Number(opt('--cpu', '1')) > 1) await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: Number(opt('--cpu', '1')) })
  await page.goto(`http://localhost:${opt('--port', '3101')}/`)
  await page.waitForSelector('.stage[data-ready="true"]', { timeout: 60000 })
  const other = jam ? await noise() : null
  if (other) setTimeout(() => other.close(), jam * 1000)
  const out = await page.evaluate(async (sec) => {
    const c = document.querySelector('canvas')
    const max = document.documentElement.scrollHeight - innerHeight
    const t0 = performance.now()
    let last = t0
    const half = Array.from({ length: sec * 2 }, () => [])
    const size = []
    for (;;) {
      const t = await new Promise(requestAnimationFrame)
      const k = (t - t0) / 1000
      if (k >= sec) break
      if (k > 0) half[Math.floor(k * 2)].push(t - last)
      last = t
      const now = `уровень ${c.dataset.level ?? '-'}, ${c.height}`
      if (size.at(-1)?.[1] !== now) size.push([+k.toFixed(1), now])
      scrollTo(0, ((0.25 * k) / sec) * max)
    }
    return { fps: half.map((h) => Math.round((1000 * h.length) / h.reduce((a, b) => a + b, 0))).join(' '), worst: Math.round(Math.max(...half.flat())), size: size.map((s) => s.join(' с: ')).join(' → ') }
  }, sec)
  console.log(`${r}: FPS по полсекунды ${out.fps} | худший кадр ${out.worst} мс | качество ${out.size}`)
  await browser.close()
}
