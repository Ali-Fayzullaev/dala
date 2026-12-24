// Правило качества на придуманных устройствах, без браузера: node scripts/pacer.mjs
import assert from 'node:assert/strict'
import { createPacer } from '../src/scene/pacer.ts'

/** fps(t, уровень) — сколько кадров даёт устройство. Возвращает смены уровня. */
function live(fps, sec = 240) {
  let level = 0
  const log = []
  let t = 0
  const pace = createPacer((n) => log.push([+t.toFixed(1), (level = n)]))
  while (t < sec) {
    const dt = 1 / fps(t, level)
    t += dt
    pace(dt)
  }
  return { log, level }
}
const show = (name, r) => console.log(`${name}: ${r.log.map(([t, n]) => `${t}с→${n}`).join(' ') || 'без смен'} | в конце ${r.level}`)

let r = live(() => 60)
show('быстрое', r)
assert.equal(r.log.length, 0)
r = live((t) => (t < 3 ? 20 : 60))
show('тяжёлый старт', r)
assert.equal(r.log.length, 0)
r = live((t) => (t % 20 < 0.2 ? 6 : 60))
show('редкие рывки', r)
assert.equal(r.log.length, 0)
r = live((t, n) => (t > 4 && t < 12 ? [28, 38, 55][n] : 60))
show('помеха на 8 секунд', r)
assert.ok(r.log.length && r.level === 0 && r.log.at(-1)[0] < 45)
r = live((t, n) => [35, 60, 60][n])
show('тянет только уровень 1', r)
assert.ok(r.level === 1 && r.log.length <= 7)
r = live((t, n) => [20, 32, 58][n])
show('слабое', r)
assert.ok(r.level === 2 && r.log.length <= 8)
r = live(() => 30)
show('режим экономии, всегда 30', r)
assert.ok(r.level === 0 && r.log.length === 6)
r = live((t, n) => [90, 120, 120][n])
show('экран 120 Гц', r)
assert.equal(r.log.length, 0)
console.log('всё верно')
