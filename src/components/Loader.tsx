'use client'

import { useEffect, useRef } from 'react'
import { load } from '@/real/load'
import { strokes } from '@/real/shanyrak'

const LINES = strokes()
const TOTAL = LINES.reduce((s, l) => s + l.len, 0)
let from = 0
/** Доля пути, на которой начинается и кончается каждая линия. */
const SPANS = LINES.map((l) => {
  const a = from
  from += l.len / TOTAL
  return [a, from] as const
})

/** Тёмный экран: шанырак рисуется одной линией по настоящему ходу загрузки. Виден, только пока на html стоит data-live. */
export function Loader({ onDone }: { onDone?: () => void }) {
  const root = useRef<HTMLDivElement>(null)
  const done = useRef(onDone)
  useEffect(() => void (done.current = onDone), [onDone])
  useEffect(() => {
    const el = root.current!
    const paths = [...el.querySelectorAll('path')]
    const digits = el.querySelector('output')!
    let shown = 0
    let last = performance.now()
    let id = 0
    let drawn = -1
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      // всё загружено: линия дорисовывается сразу, без нарочного ожидания
      shown += (load.p - shown) * (1 - Math.exp(-dt * (load.p >= 1 ? 16 : 7)))
      if (load.p >= 1 && shown > 0.985) shown = 1
      if (Math.abs(shown - drawn) > 0.0005) {
        drawn = shown
        paths.forEach((p, i) => {
          const [a, b] = SPANS[i]!
          const k = Math.min(1, Math.max(0, (shown - a) / (b - a)))
          p.style.strokeDashoffset = String(1 - k)
          p.style.visibility = k > 0 ? 'visible' : 'hidden'
        })
        digits.textContent = `${Math.floor(shown * 100)}%`
      }
      if (shown >= 1) return done.current?.()
      id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [])
  return (
    <div className="loader" ref={root} role="status" aria-label="Загрузка">
      <svg viewBox="-170 -170 340 340" aria-hidden="true">
        {LINES.map((l) => (
          <path key={l.d} d={l.d} pathLength={1} />
        ))}
      </svg>
      <output aria-hidden="true">0%</output>
    </div>
  )
}
