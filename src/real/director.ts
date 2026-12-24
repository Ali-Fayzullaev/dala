import { BlendFunction, BloomEffect, EffectComposer, EffectPass, RenderPass } from 'postprocessing'
import { HalfFloatType, type PerspectiveCamera, type WebGLRenderer } from 'three'
import { clamp01, day, replay } from '@/scene/progress'
import { loadPictures } from './assets'
import { CurtainEffect } from './curtain'
import { createDawn } from './dawn'
import { GateEffect } from './gate'
import { FilmEffect } from './lens'
import { mark } from './load'
import { warm, type Shot } from './shot'

export type Director = Awaited<ReturnType<typeof createDirector>>
/** Где рассвет уходит в траву: середина перехода и его полуширина. */
export const DAWN_END = 0.15
const HALF = 0.017

/** Режиссёр: одна плёнка на весь день, сцены сменяются в местах, закрытых травой, крылом, светом или водой. */
export async function createDirector(gl: WebGLRenderer, camera: PerspectiveCamera, phone: boolean) {
  const dawn = await createDawn(camera, phone)
  const film = new FilmEffect()
  const gate = new GateEffect()
  const curtain = new CurtainEffect()
  curtain.grass = (await loadPictures({ thicket: 0.18 }, phone, true)).thicket
  const bloom = new BloomEffect({ blendFunction: BlendFunction.ADD, mipmapBlur: true, luminanceThreshold: 4, luminanceSmoothing: 2, intensity: 0.16, radius: 0.8, levels: phone ? 6 : 8 })
  const composer = new EffectComposer(gl, { frameBufferType: HalfFloatType, multisampling: 0 })
  const view = new RenderPass(dawn.scene, camera)
  composer.addPass(view)
  // шанырак и трава отдельным проходом: свечение должно видеть их, а не сцену за ними
  const hatch = new EffectPass(camera, gate, curtain)
  composer.addPass(hatch)
  composer.addPass(new EffectPass(camera, bloom, film))
  const shots: Shot[] = [dawn]
  let level = 0
  /** Вылет из юрты: 0–1, единица значит «уже на воле». */
  let intro = 1
  let rush = false
  let held = false

  const aim = (shot: Shot, time: number, dt: number) => {
    if (view.mainScene !== shot.scene) view.mainScene = shot.scene
    const look = shot.aim(day.p, time, dt)
    if (intro < 1) {
      // летим сверху и сзади, взгляд сначала прямо на солнце
      const k = 1 - clamp01((intro - 0.24) / 0.76)
      const e = k * k * (3 - 2 * k)
      const [sx, sy, sz] = look.sun ?? [0, 0.1, -1]
      camera.position.y += 6 * e * k
      camera.position.z += 10 * e
      camera.rotation.y += (Math.atan2(-sx, -sz) - camera.rotation.y) * e
      camera.rotation.x += (Math.asin(sy) - camera.rotation.x) * e
      camera.updateMatrixWorld(true)
    }
    film.exposure = look.exposure
    film.hush = (look.hush ?? 0) * clamp01((intro - 0.8) / 0.2)
  }

  return {
    /** Последняя часть загрузки: шейдеры и текстуры уходят в видеокарту под экраном шанырака. */
    async prepare(alive: () => boolean) {
      aim(dawn, 20, 0.016)
      await warm(gl, dawn.scene, camera, (k) => mark('shaders', k * 0.9), alive)
      gate.t = 0
      composer.render(0.016)
      gl.getContext().flush()
      mark('shaders', 1)
    },
    /** Начать вылет. */
    open() {
      intro = 0
      gate.t = 0
      rush = false
    },
    /** Человек торопится: досматриваем за треть секунды. */
    skip: () => void (rush = true),
    /** Остановить вылет на кадре k: для проверочных снимков. */
    hold(k: number) {
      intro = k
      held = k < 1
    },
    flying: () => intro < 1,
    /** Рисует кадр сам или отвечает false: пора прежней сцене. */
    render(time: number, dt: number) {
      if (replay.on || day.p > DAWN_END) return false
      if (intro < 1) {
        if (!held) intro = Math.min(1, intro + dt / (rush ? 0.35 : 2.7))
        gate.t = intro
      }
      const k = clamp01((day.p - DAWN_END + HALF) / (2 * HALF))
      curtain.set(k, time)
      hatch.enabled = intro < 1 || k > 0
      aim(dawn, time, dt)
      composer.render(dt)
      return true
    },
    resize(w: number, h: number) {
      composer.setSize(w, h, false)
      shots.forEach((s) => s.resize?.(w * gl.getPixelRatio(), h * gl.getPixelRatio()))
    },
    setLevel(n: number) {
      level = n
      shots.forEach((s) => s.setLevel?.(level))
    },
    dispose() {
      composer.dispose()
      shots.forEach((s) => s.dispose())
    },
  }
}
