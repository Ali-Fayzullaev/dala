'use client'

import dynamic from 'next/dynamic'
import { useCallback, useEffect, useState, type MouseEvent } from 'react'
import { copy } from '@/content'
import { chosen, P_END, pointer, STOPS } from '@/scene/progress'
import { Booking } from './Booking'
import { Dawn, Foot, Hint, Menu, Morning, Night, Noon, Stay } from './blocks'
import { Replay } from './Replay'
import { Sound } from './Sound'
import { Picture } from './Still'
import { goTo, useDayScroll } from './useDayScroll'

const SceneCanvas = dynamic(() => import('./SceneCanvas'), { ssr: false })

const go = (id: 'top' | 'stay' | 'book') => ({
  href: `#${id}`,
  onClick: (e: MouseEvent) => {
    e.preventDefault()
    goTo(id === 'top' ? 0 : STOPS[id])
  },
})
const pick = (i: number) => void (chosen.i = i)

export function Experience({ onFail }: { onFail: () => void }) {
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
        <div className="poster" aria-hidden="true">
          <Picture name="dawn" first />
        </div>
        <div className="scene" aria-hidden="true">
          <SceneCanvas onReady={onReady} onFail={onFail} />
        </div>
        <Menu go={go} />
        <Dawn />
        <Hint />
        <Morning />
        <Noon />
        <Stay go={go} onPick={pick} />
        <Night />
        <section className="hearth" id="book" data-line="hearth">
          <h2>{copy.hearth.title}</h2>
          <Booking />
          <Replay />
        </section>
        <Foot>
          <Sound />
        </Foot>
      </div>
    </main>
  )
}
