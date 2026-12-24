'use client'

import dynamic from 'next/dynamic'
import { useCallback, useState, useSyncExternalStore } from 'react'
import { Still } from './Still'

const Experience = dynamic(() => import('./Experience').then((m) => m.Experience), { ssr: false, loading: () => <Still /> })

const calm = '(prefers-reduced-motion: reduce)'
let webgl: boolean | undefined
const hasWebgl = () => {
  if (webgl === undefined) {
    const gl = document.createElement('canvas').getContext('webgl2')
    webgl = !!gl && 'DecompressionStream' in window
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  }
  return webgl
}
const subscribe = (on: () => void) => {
  const m = matchMedia(calm)
  m.addEventListener('change', on)
  return () => m.removeEventListener('change', on)
}

/** Живая сцена там, где она уместна и возможна, иначе готовые кадры. */
export function Day() {
  const alive = useSyncExternalStore(
    subscribe,
    () => !matchMedia(calm).matches && hasWebgl(),
    () => false,
  )
  const [broken, setBroken] = useState(false)
  const onFail = useCallback(() => setBroken(true), [])
  return alive && !broken ? <Experience onFail={onFail} /> : <Still />
}
