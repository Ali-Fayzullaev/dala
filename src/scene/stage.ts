import { BloomEffect, EffectComposer, EffectPass, RenderPass } from 'postprocessing'
import { BufferGeometry, Float32BufferAttribute, HalfFloatType, Material, Mesh, Scene, Vector2, Vector3, WebGLRenderTarget, type Object3D, type PerspectiveCamera, type WebGLRenderer } from 'three'
import { GradeEffect, RaysEffect, RippleEffect } from './effects'
import { CROSS, day, replay, step } from './progress'
import type { World } from './world'

export type Stage = ReturnType<typeof createStage>

/** Рендер кадра и подготовка шейдеров. Живёт вне React, чтобы управлять порядком проходов. */
export function createStage(gl: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, world: World) {
  const rays = new RaysEffect()
  const ripple = new RippleEffect()
  const grade = new GradeEffect()
  const bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 0.86, luminanceSmoothing: 0.35, intensity: 0.55, radius: 0.78 })
  const composer = new EffectComposer(gl, { frameBufferType: HalfFloatType, multisampling: 4 })
  composer.addPass(new RenderPass(scene, camera))
  composer.addPass(new EffectPass(camera, ripple, rays, bloom, grade))
  const sun = new Vector3()
  const size = gl.getDrawingBufferSize(new Vector2())
  world.resize(size.x, size.y)

  /** Лучи знают, где солнце на экране, и гаснут, когда оно уходит из кадра. */
  const aimRays = () => {
    const { uSun, uLight, uGlow, uDisc } = world.shared
    sun.copy(camera.position).addScaledVector(uSun.value, 1000).project(camera)
    rays.sun.set(sun.x * 0.5 + 0.5, sun.y * 0.5 + 0.5)
    rays.tint.set(uLight.value.r, uLight.value.g, uLight.value.b)
    const out = Math.max(Math.abs(sun.x), Math.abs(sun.y))
    rays.power = sun.z < 1 ? uDisc.value * uGlow.value * 0.95 * Math.min(1, Math.max(0, 1.35 - out) * 2) : 0
  }

  /** Все материалы проходов, включая спрятанные внутри свечения. */
  const passMaterials = () => {
    const found = new Set<Material>()
    const seen = new Set<object>()
    const walk = (o: unknown, depth: number) => {
      if (!o || typeof o !== 'object' || seen.has(o) || depth > 4) return
      seen.add(o)
      if (o instanceof Material) return void found.add(o)
      if (o === gl || o === scene || o === camera || ArrayBuffer.isView(o)) return
      Object.values(o).forEach((v) => walk(v, depth + 1))
    }
    composer.passes.forEach((p) => walk(p, 0))
    return [...found]
  }

  /**
   * Собирает все шейдеры в фоне, потом по одному рисует предметы в крошечный буфер.
   * Так видеокарта получает буферы и текстуры порциями и страница не замирает.
   */
  async function prepare(alive: () => boolean) {
    const target = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: 4 })
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
    const lab = new Scene()
    passMaterials().forEach((m) => lab.add(new Mesh(g, m)))
    gl.setRenderTarget(target)
    const jobs = [gl.compileAsync(world.root, camera, scene), gl.compileAsync(lab, camera)]
    gl.setRenderTarget(null)
    jobs.push(gl.compileAsync(lab, camera))
    await Promise.all(jobs)
    const items: Object3D[] = []
    world.root.traverse((o) => 'isMesh' in o && items.push(o))
    const show = items.map((o) => o.visible)
    items.forEach((o) => (o.visible = false))
    let t0 = performance.now()
    for (const o of items) {
      if (!alive()) return
      o.visible = true
      gl.setRenderTarget(target)
      gl.render(scene, camera)
      gl.setRenderTarget(null)
      o.visible = false
      if (performance.now() - t0 > 10) {
        await new Promise(requestAnimationFrame)
        t0 = performance.now()
      }
    }
    items.forEach((o, i) => (o.visible = show[i]!))
    target.dispose()
    g.dispose()
  }

  return {
    prepare,
    render(dt: number) {
      aimRays()
      const d = day.p - CROSS
      ripple.power = d < 0 ? step(-0.014, 0, d) : 1 - step(0, 0.02, d)
      ripple.phase = d * 22 + world.shared.uTime.value * 0.05
      const inside = step(0.92, 0.95, day.p) * (1 - replay.mix)
      const stay = step(0.5, 0.53, day.p) * (1 - step(0.597, 0.617, day.p))
      if (inside > 0) grade.panel.set(0.075, 0.03, 0.035, 0.9 * inside)
      else grade.panel.set(0.13, 0.05, 0.14, 0.8 * stay)
      world.reflect(gl, scene, camera)
      composer.render(dt)
    },
    resize(w: number, h: number) {
      composer.setSize(w, h, false)
      world.resize(w * gl.getPixelRatio(), h * gl.getPixelRatio())
    },
    setLevel(n: number) {
      composer.multisampling = [4, 2, 0][n]!
      bloom.intensity = n > 1 ? 0.45 : 0.55
      world.setLevel(n)
    },
    dispose() {
      composer.dispose()
      world.dispose()
    },
  }
}
