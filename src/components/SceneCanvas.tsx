'use client'

import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import type { PerspectiveCamera } from 'three'
import { createStage, type Stage } from '@/scene/stage'
import { createWorld, type World } from '@/scene/world'

function Scene({ density, onReady }: { density: number; onReady: () => void }) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const size = useThree((s) => s.size)
  const dpr = useThree((s) => s.viewport.dpr)
  const live = useRef<{ world: World; stage: Stage; ready: boolean } | null>(null)

  useEffect(() => {
    let alive = true
    const start = async () => {
      const world = await createWorld(density, matchMedia('(pointer: coarse)').matches ? 5 : 12)
      if (!alive) return world.dispose()
      const stage = createStage(gl, scene, camera, world)
      const it = { world, stage, ready: false }
      live.current = it
      scene.add(world.root)
      world.update(camera, 20, 0.016)
      await stage.prepare(() => alive)
      if (!alive) return
      if (process.env.NODE_ENV === 'development') Object.assign(window, { dala: { world, camera } })
      it.ready = true
      onReady()
    }
    void start()
    return () => {
      alive = false
      if (live.current) {
        scene.remove(live.current.world.root)
        live.current.stage.dispose()
      }
      live.current = null
    }
  }, [density, gl, scene, camera, onReady])

  useEffect(() => live.current?.stage.resize(size.width, size.height), [size, dpr])

  // приоритет 1: R3F отдаёт отрисовку нам
  useFrame((state, delta) => {
    const it = live.current
    if (!it?.ready) return
    it.world.update(camera, state.clock.elapsedTime + 20, Math.min(delta, 0.05))
    it.stage.render(delta)
  }, 1)

  return null
}

export default function SceneCanvas({ density, onReady }: { density: number; onReady: () => void }) {
  return (
    <Canvas
      flat
      dpr={[1, 1.5]}
      camera={{ fov: 42, near: 0.12, far: 9000 }}
      gl={{ antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' }}
    >
      <Scene density={density} onReady={onReady} />
    </Canvas>
  )
}
