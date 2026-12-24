'use client'

import dynamic from 'next/dynamic'
import { useCallback, useEffect, useState, type MouseEvent } from 'react'
import { copy } from '@/content'
import { chosen, P_END, pointer, STOPS } from '@/scene/progress'
import { Booking } from './Booking'
import { Replay } from './Replay'
import { goTo, useDayScroll } from './useDayScroll'

const SceneCanvas = dynamic(() => import('./SceneCanvas'), { ssr: false })

const link = (p: number) => ({
  onClick: (e: MouseEvent) => {
    e.preventDefault()
    goTo(p)
  },
})

export function Experience() {
  const [ready, setReady] = useState(false)
  const onReady = useCallback(() => setReady(true), [])
  useDayScroll()

  useEffect(() => {
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      pointer.x = (e.clientX / innerWidth) * 2 - 1
      pointer.y = 1 - (e.clientY / innerHeight) * 2
      pointer.on = 1
    }
    const leave = () => (pointer.on = 0)
    addEventListener('pointermove', move, { passive: true })
    document.documentElement.addEventListener('pointerleave', leave)
    return () => {
      removeEventListener('pointermove', move)
      document.documentElement.removeEventListener('pointerleave', leave)
    }
  }, [])

  return (
    <main style={{ height: `${100 + P_END * 2600}vh` }}>
      <div className="stage" data-ready={ready} data-p-end={P_END}>
        <div className="scene" aria-hidden="true">
          <SceneCanvas density={1} onReady={onReady} />
        </div>
        <nav>
          <a href="#top" className="brand" {...link(0)}>
            {copy.name}
          </a>
          <a href="#stay" {...link(STOPS.stay)}>
            {copy.stay.title}
          </a>
          <a href="#book" {...link(STOPS.book)}>
            {copy.book}
          </a>
        </nav>
        <section className="dawn" data-line="dawn">
          <h1 className="sr-only">{copy.name}</h1>
          <p>
            {copy.tagline.map((l) => (
              <span key={l}>{l} </span>
            ))}
          </p>
        </section>
        <p className="hint" data-line="hint">
          {copy.hint}
        </p>
        <p className="morning" data-line="morning">
          {copy.morning}
        </p>
        <p className="noon" data-line="day">
          {copy.day.map((l) => (
            <span key={l}>{l} </span>
          ))}
        </p>
        <section className="stay" id="stay" data-line="stay">
          <h2>{copy.stay.title}</h2>
          <ul>
            {copy.stay.yurts.map((y, i) => {
              const pick = (on: boolean) => () => void (chosen.i = on ? i : -1)
              return (
                <li key={y.name}>
                  <a href="#book" {...link(STOPS.book)} onPointerEnter={pick(true)} onPointerLeave={pick(false)} onFocus={pick(true)} onBlur={pick(false)}>
                    <strong>{y.name}</strong>
                    <span>{y.about}</span>
                    <em>{y.price}</em>
                  </a>
                </li>
              )
            })}
          </ul>
        </section>
        <p className="night" data-line="night">
          {copy.night.map((l) => (
            <span key={l}>{l} </span>
          ))}
        </p>
        <section className="hearth" id="book" data-line="hearth">
          <h2>{copy.hearth.title}</h2>
          <Booking />
          <Replay />
        </section>
        <footer>{copy.concept}</footer>
      </div>
    </main>
  )
}
