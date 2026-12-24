'use client'

import dynamic from 'next/dynamic'
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { load } from '@/real/load'
import { Loader } from './Loader'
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

/** Убрать экран загрузки. */
const lift = () => {
  clearTimeout((window as { __late?: number }).__late)
  document.documentElement.removeAttribute('data-live')
}
const open = () => {
  load.open()
  lift()
}

/** Живая сцена там, где она уместна и возможна, иначе готовые кадры. */
export function Day() {
  const alive = useSyncExternalStore(
    subscribe,
    () => !matchMedia(calm).matches && hasWebgl(),
    () => false,
  )
  const [broken, setBroken] = useState(false)
  const onFail = useCallback(() => {
    lift()
    setBroken(true)
  }, [])
  // двадцать секунд прошли: открываем страницу из готовых кадров
  useEffect(() => {
    addEventListener('dala:late', onFail)
    if ('late' in document.documentElement.dataset) queueMicrotask(onFail)
    return () => removeEventListener('dala:late', onFail)
  }, [onFail])
  return (
    <>
      {!broken && <Loader onDone={open} />}
      {alive && !broken ? <Experience onFail={onFail} /> : <Still />}
    </>
  )
}
