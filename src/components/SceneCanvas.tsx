'use client'

import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import type { PerspectiveCamera } from 'three'
import { createDirector, type Director } from '@/real/director'
import { load, mark } from '@/real/load'
import { createPacer } from '@/scene/pacer'
import type { Stage } from '@/scene/stage'
import type { World } from '@/scene/world'

type Props = { onOpen: () => void; onFail: () => void }
/** Плотность пикселей для каждого уровня качества. */
const DPR = [1.5, 1.1, 0.8] as const
mark('code', 1)
/** Метки на холсте для проверочных скриптов. */
const note = (el: HTMLElement, name: string, value: string) => void (el.dataset[name] = value)

function Scene({ onOpen, onFail }: Props) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const size = useThree((s) => s.size)
  const dpr = useThree((s) => s.viewport.dpr)
  const setDpr = useThree((s) => s.setDpr)
  const live = useRef<{ film: Director; old?: { world: World; stage: Stage }; pace: (dt: number) => void; on: boolean; told: boolean } | null>(null)

  useEffect(() => {
    let alive = true
    const start = async () => {
      const phone = matchMedia('(pointer: coarse)').matches
      const film = await createDirector(gl, camera, phone)
      if (!alive) return film.dispose()
      const setLevel = (n: number) => {
        film.setLevel(n)
        live.current?.old?.stage.setLevel(n)
        setDpr(Math.min(devicePixelRatio, DPR[n]!))
        // уровень виден проверочным скриптам
        note(gl.domElement, 'level', String(n))
      }
      const it = { film, pace: createPacer(setLevel), on: false, told: false } as NonNullable<typeof live.current>
      live.current = it
      await film.prepare(() => alive)
      if (!alive) return
      Object.assign(window, { dala: { film, camera, setLevel } })
      load.open = () => {
        film.open()
        it.on = true
      }
      mark('scene', 1)
      // остальной день подгружается, пока человек смотрит рассвет
      const [{ createWorld }, { createStage }] = await Promise.all([import('@/scene/world'), import('@/scene/stage')])
      const world = await createWorld(phone ? 0.75 : 1, phone ? 5 : 12)
      if (!alive) return world.dispose()
      const stage = createStage(gl, scene, camera, world)
      scene.add(world.root)
      await stage.prepare(() => alive)
      it.old = { world, stage }
      await film.more(() => alive)
      note(gl.domElement, 'full', 'true')
    }
    // не загрузилась сцена или пропал контекст: показываем готовые кадры
    start().catch((e: unknown) => {
      console.error(e)
      if (alive) onFail()
    })
    const lost = () => alive && onFail()
    const hurry = () => live.current?.film.skip()
    gl.domElement.addEventListener('webglcontextlost', lost)
    const calls = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const
    calls.forEach((c) => addEventListener(c, hurry, { passive: true }))
    return () => {
      alive = false
      load.open = () => {}
      gl.domElement.removeEventListener('webglcontextlost', lost)
      calls.forEach((c) => removeEventListener(c, hurry))
      live.current?.film.dispose()
      if (live.current?.old) {
        scene.remove(live.current.old.world.root)
        live.current.old.stage.dispose()
      }
      live.current = null
    }
  }, [gl, scene, camera, setDpr, onFail])

  useEffect(() => {
    live.current?.film.resize(size.width, size.height)
    live.current?.old?.stage.resize(size.width, size.height)
  }, [size, dpr])

  // приоритет 1: R3F отдаёт отрисовку нам
  useFrame((state, delta) => {
    const it = live.current
    if (!it?.on) return
    if (!it.told && !it.film.flying()) {
      it.told = true
      onOpen()
    }
    if (it.told) it.pace(delta)
    const time = state.clock.elapsedTime + 20
    const mine = it.film.render(time, delta)
    const page = gl.domElement.closest<HTMLElement>('.stage')
    if (page) page.dataset.film = String(mine)
    if (mine || !it.old) return
    it.old.world.update(camera, time, Math.min(delta, 0.05))
    it.old.stage.render(delta)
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
