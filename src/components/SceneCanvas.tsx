'use client'

import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer } from '@react-three/postprocessing'
import { useEffect, useMemo, useRef } from 'react'
import { HalfFloatType, Vector3, WebGLRenderTarget, type PerspectiveCamera } from 'three'
import { BrushEffect, GradeEffect, RaysEffect } from '@/scene/effects'
import type { Variant } from '@/scene/variants'
import { createWorld, type World } from '@/scene/world'

const sunPoint = new Vector3()

/** Лучи знают, где солнце на экране, и гаснут, когда оно уходит из кадра. */
function aimRays(rays: RaysEffect, world: World, cam: PerspectiveCamera) {
  const { uSun, uLight, uGlow } = world.shared
  sunPoint.copy(cam.position).addScaledVector(uSun.value, 1000).project(cam)
  rays.sun.set(sunPoint.x * 0.5 + 0.5, sunPoint.y * 0.5 + 0.5)
  rays.tint.set(uLight.value.r, uLight.value.g, uLight.value.b)
  const out = Math.max(Math.abs(sunPoint.x), Math.abs(sunPoint.y))
  rays.power = sunPoint.z < 1 ? uGlow.value * 0.95 * Math.min(1, Math.max(0, 1.35 - out) * 2) : 0
}

function Scene({ variant, density, onReady }: { variant: Variant; density: number; onReady: () => void }) {
  const world = useMemo(() => createWorld(variant, density), [variant, density])
  const brush = useMemo(() => (variant.id === 1 ? new BrushEffect(6.2) : null), [variant])
  const rays = useMemo(() => (variant.id === 3 ? new RaysEffect() : null), [variant])
  const grade = useMemo(() => new GradeEffect(variant.id), [variant])
  const camera = useThree((s) => s.camera) as PerspectiveCamera
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const frames = useRef(0)
  const compiled = useRef(false)

  // Шейдеры собираются в фоне под тот же HDR-буфер, иначе первый кадр замораживает страницу.
  useEffect(() => {
    let live = true
    const buffer = new WebGLRenderTarget(4, 4, { type: HalfFloatType })
    gl.setRenderTarget(buffer)
    const job = gl.compileAsync(world.root, camera, scene)
    gl.setRenderTarget(null)
    void job.finally(() => {
      buffer.dispose()
      if (live) compiled.current = true
    })
    return () => {
      live = false
      compiled.current = false
      world.dispose()
    }
  }, [world, gl, camera, scene])

  useFrame((state, delta) => {
    world.update(camera, state.clock.elapsedTime + 20, Math.min(delta, 0.05), compiled.current)
    if (rays) aimRays(rays, world, camera)
    if (compiled.current && ++frames.current === 4) onReady()
  })

  return (
    <>
      <primitive object={world.root} />
      <EffectComposer multisampling={variant.multisampling} enableNormalPass={false}>
        {brush ? <primitive object={brush} /> : <></>}
        {rays ? <primitive object={rays} /> : <></>}
        {variant.id === 2 ? (
          <></>
        ) : (
          <Bloom mipmapBlur luminanceThreshold={0.86} luminanceSmoothing={0.35} intensity={variant.id === 3 ? 0.55 : 0.3} radius={0.78} />
        )}
        <primitive object={grade} />
      </EffectComposer>
    </>
  )
}

export default function SceneCanvas({ variant, density, onReady }: { variant: Variant; density: number; onReady: () => void }) {
  return (
    <Canvas
      flat
      dpr={[1, 1.5]}
      camera={{ fov: 42, near: 0.12, far: 9000 }}
      gl={{ antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' }}
    >
      <Scene key={variant.id} variant={variant} density={density} onReady={onReady} />
    </Canvas>
  )
}
