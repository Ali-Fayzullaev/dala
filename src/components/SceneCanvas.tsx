'use client'

import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import type { PerspectiveCamera } from 'three'
import { createFilm, type Film } from '@/real/film'
import { createPacer } from '@/scene/pacer'
import { createStage, type Stage } from '@/scene/stage'
import { createWorld, type World } from '@/scene/world'

type Props = { onReady: () => void; onFail: () => void }
/** Плотность пикселей для каждого уровня качества. */
const DPR = [1.5, 1.1, 0.8] as const

function Scene({ onReady, onFail }: Props) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const size = useThree((s) => s.size)
  const dpr = useThree((s) => s.viewport.dpr)
  const setDpr = useThree((s) => s.setDpr)
  const live = useRef<{ world: World; stage: Stage; film: Film; pace: (dt: number) => void; ready: boolean } | null>(null)

  useEffect(() => {
    let alive = true
    const start = async () => {
      const phone = matchMedia('(pointer: coarse)').matches
      const [world, film] = await Promise.all([createWorld(phone ? 0.75 : 1, phone ? 5 : 12), createFilm(gl, camera, phone)])
      if (!alive) {
        film.dispose()
        return world.dispose()
      }
      const stage = createStage(gl, scene, camera, world)
      const setLevel = (n: number) => {
        stage.setLevel(n)
        film.setLevel(n)
        setDpr(Math.min(devicePixelRatio, DPR[n]!))
        // уровень виден проверочным скриптам
        gl.domElement.dataset.level = String(n)
      }
      const it = { world, stage, film, pace: createPacer(setLevel), ready: false }
      live.current = it
      scene.add(world.root)
      world.update(camera, 20, 0.016)
      await stage.prepare(() => alive)
      if (!alive) return
      await film.prepare(() => alive)
      if (!alive) return
      if (process.env.NODE_ENV === 'development') Object.assign(window, { dala: { world, film, camera, setLevel } })
      it.ready = true
      onReady()
    }
    // не загрузилась модель или пропал контекст: показываем готовые кадры
    start().catch((e: unknown) => {
      console.error(e)
      if (alive) onFail()
    })
    const lost = () => alive && onFail()
    gl.domElement.addEventListener('webglcontextlost', lost)
    return () => {
      alive = false
      gl.domElement.removeEventListener('webglcontextlost', lost)
      if (live.current) {
        scene.remove(live.current.world.root)
        live.current.stage.dispose()
        live.current.film.dispose()
      }
      live.current = null
    }
  }, [gl, scene, camera, setDpr, onReady, onFail])

  useEffect(() => {
    live.current?.stage.resize(size.width, size.height)
    live.current?.film.resize(size.width, size.height)
  }, [size, dpr])

  // приоритет 1: R3F отдаёт отрисовку нам
  useFrame((state, delta) => {
    const it = live.current
    if (!it?.ready) return
    it.pace(delta)
    const time = state.clock.elapsedTime + 20
    const dawn = it.film.share()
    const page = gl.domElement.closest<HTMLElement>('.stage')
    if (page) page.dataset.film = String(dawn > 0.5)
    if (dawn === 1) return it.film.render(time, delta)
    if (dawn > 0) it.film.hold(time, delta)
    else it.film.drop()
    it.world.update(camera, time, Math.min(delta, 0.05))
    it.stage.render(delta)
    if (dawn > 0) it.film.dissolve(dawn)
  }, 1)

  return null
}

export default function SceneCanvas(props: Props) {
  return (
    <Canvas
      flat
      dpr={[1, DPR[0]]}
      camera={{ fov: 42, near: 0.12, far: 9000 }}
      gl={{ antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' }}
    >
      <Scene {...props} />
    </Canvas>
  )
}
