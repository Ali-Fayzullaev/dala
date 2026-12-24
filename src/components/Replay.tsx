'use client'

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as Drag } from 'react'
import { copy } from '@/content'
import { arc, replay } from '@/scene/progress'

const HOURS = ['Рассвет', 'Утро', 'День', 'Закат', 'Ночь'] as const
const hour = (s: number) => HOURS[s < 0.14 ? 0 : s < 0.36 ? 1 : s < 0.7 ? 2 : s < 0.95 ? 3 : 4]

/** «Прожить день ещё раз»: солнце на небе стоит ровно под пальцем и ведёт за собой свет долины. */
export function Replay() {
  const [on, setOn] = useState(false)
  const [veil, setVeil] = useState(false)
  const [s, setS] = useState(0.08)
  const handle = useRef<HTMLDivElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const timer = useRef(0)

  const move = useCallback((v: number) => {
    const k = Math.min(1, Math.max(0, v))
    replay.s = k
    setS(k)
  }, [])

  /** Смена места идёт под короткой темнотой. */
  const flip = useCallback((next: boolean) => {
    setVeil(true)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      replay.on = next
      replay.mix = next ? 1 : 0
      if (next) move(0.08)
      setOn(next)
      timer.current = window.setTimeout(() => {
        setVeil(false)
        ;(next ? handle.current : opener.current)?.focus({ preventScroll: true })
      }, 120)
    }, 480)
  }, [move])

  useEffect(() => {
    if (!on) return
    const leave = () => flip(false)
    const esc = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && leave()
    addEventListener('wheel', leave, { passive: true, once: true })
    addEventListener('keydown', esc)
    addEventListener('dala:go', leave)
    return () => {
      removeEventListener('wheel', leave)
      removeEventListener('keydown', esc)
      removeEventListener('dala:go', leave)
    }
  }, [on, flip])
  useEffect(
    () => () => {
      clearTimeout(timer.current)
      replay.on = false
      replay.mix = 0
    },
    [],
  )

  const drag = (e: Drag<HTMLDivElement>) => {
    if (e.type === 'pointerdown') e.currentTarget.setPointerCapture(e.pointerId)
    if (e.buttons || e.type === 'pointerdown') move(arc.at(e.clientX / innerWidth))
  }
  const keys = (e: KeyboardEvent) => {
    const d = { ArrowRight: 0.02, ArrowUp: 0.02, PageUp: 0.1, ArrowLeft: -0.02, ArrowDown: -0.02, PageDown: -0.1, Home: -1, End: 1 }[e.key]
    if (d === undefined) return
    e.preventDefault()
    move(s + d)
  }
  const [x, y] = arc.point(s)
  const path = Array.from({ length: 49 }, (_, i) => arc.point(i / 48).map((v) => (v * 100).toFixed(2)).join(' ')).join(' L')

  return (
    <>
      <button type="button" className="again" ref={opener} onClick={() => flip(true)}>
        {copy.replay}
      </button>
      {on && (
        <div className="replay" onPointerDown={drag} onPointerMove={drag}>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <path d={`M${path}`} />
          </svg>
          <div
            className="sun"
            ref={handle}
            role="slider"
            tabIndex={0}
            aria-label={copy.replay}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(s * 100)}
            aria-valuetext={hour(s)}
            onKeyDown={keys}
            style={{ left: `${x * 100}%`, top: `${y * 100}%` }}
          />
          <output>{hour(s)}</output>
          <button type="button" className="close" aria-label="Закрыть" onPointerDown={(e) => e.stopPropagation()} onClick={() => flip(false)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 5l14 14M19 5L5 19" />
            </svg>
          </button>
        </div>
      )}
      <div className="blink" data-on={veil} />
    </>
  )
}
