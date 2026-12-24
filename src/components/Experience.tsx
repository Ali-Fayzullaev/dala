'use client'

import dynamic from 'next/dynamic'
import { useEffect, useState } from 'react'
import { copy } from '@/content'
import { P_END, pointer } from '@/scene/progress'
import { VARIANTS, type VariantId } from '@/scene/variants'
import { useDayScroll } from './useDayScroll'

const SceneCanvas = dynamic(() => import('./SceneCanvas'), { ssr: false })

export function Experience({ id }: { id: VariantId }) {
  const [ready, setReady] = useState(false)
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
    <main data-style={id} style={{ height: `${100 + P_END * 2600}vh` }}>
      <div className="stage" data-ready={ready} data-p-end={P_END}>
        <div className="scene" aria-hidden="true">
          <SceneCanvas variant={VARIANTS[id]} density={1} onReady={() => setReady(true)} />
        </div>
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
        <footer>{copy.concept}</footer>
      </div>
    </main>
  )
}
