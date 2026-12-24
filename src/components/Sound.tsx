'use client'

import { useEffect, useRef, useState } from 'react'
import { copy } from '@/content'
import { createSound } from '@/scene/sound'

/** Звук включает только человек. */
export function Sound() {
  const [on, setOn] = useState(false)
  const sound = useRef<ReturnType<typeof createSound> | null>(null)
  useEffect(() => () => sound.current?.dispose(), [])
  const toggle = () => {
    sound.current ??= createSound()
    sound.current.play(!on)
    setOn(!on)
  }
  return (
    <button type="button" className="sound" aria-pressed={on} onClick={toggle}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {[7, 12, 17].map((x, i) => (
          <path key={x} d={on ? `M${x} ${[8, 4, 7][i]}V${[16, 20, 17][i]}` : `M${x} 11V13`} />
        ))}
      </svg>
      {copy.sound}
    </button>
  )
}
