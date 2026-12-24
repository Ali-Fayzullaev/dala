'use client'

import type { ReactNode } from 'react'
import { copy } from '@/content'
import { Booking } from './Booking'
import { Dawn, Foot, Menu, Morning, Night, Noon, Stay } from './blocks'

/** Готовый кадр сцены. Снимает scripts/stills.mjs. */
export const Picture = ({ name, first }: { name: string; first?: boolean }) => (
  <picture>
    <source media="(max-aspect-ratio: 1/1)" srcSet={`/stills/${name}-tall.webp`} />
    <img src={`/stills/${name}.webp`} alt="" width={1920} height={1080} loading={first ? 'eager' : 'lazy'} fetchPriority={first ? 'high' : undefined} />
  </picture>
)

const Frame = ({ name, first, children }: { name: string; first?: boolean; children: ReactNode }) => (
  <div className="frame">
    <Picture name={name} first={first} />
    {children}
  </div>
)

/** Тот же день без движения: для prefers-reduced-motion, старых браузеров и первой загрузки. */
export function Still() {
  return (
    <main className="still" id="top">
      <Menu />
      <Frame name="dawn" first>
        <Dawn />
      </Frame>
      <Frame name="morning">
        <Morning />
      </Frame>
      <Frame name="day">
        <Noon />
      </Frame>
      <Frame name="sunset">
        <Stay />
      </Frame>
      <Frame name="night">
        <Night />
      </Frame>
      <Frame name="hearth">
        <section className="hearth" id="book">
          <h2>{copy.hearth.title}</h2>
          <Booking />
          <a className="again" href="#top">
            {copy.replay}
          </a>
        </section>
      </Frame>
      <Foot />
    </main>
  )
}
