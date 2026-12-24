import { BlendFunction, BloomEffect, EffectComposer, EffectPass, RenderPass } from 'postprocessing'
import { HalfFloatType, Vector2, type PerspectiveCamera, type WebGLRenderer } from 'three'
import { clamp01, CROSS, day, replay } from '@/scene/progress'
import { loadPictures } from './assets'
import { CurtainEffect } from './curtain'
import { createDawn } from './dawn'
import { GateEffect } from './gate'
import { createLake } from './lake'
import { FilmEffect } from './lens'
import { mark } from './load'
import { createNight } from './night'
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
  /** Остальной день: каждая сцена знает своё место и догружается по порядку. */
  const rest: { from: number; to: number; make: () => Promise<Shot>; shot?: Shot }[] = [
    { from: 0.45, to: CROSS, make: () => createLake(camera, phone) },
    { from: CROSS, to: 1.01, make: () => createNight(camera, phone) },
  ]
  const shots: Shot[] = [dawn]
  const now = gl.getDrawingBufferSize(new Vector2())
  let size: [number, number] = [now.x, now.y]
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
    /** Догрузить остальной день, пока человек листает. */
    async more(alive: () => boolean) {
      for (const it of rest) {
        const shot = await it.make()
        if (!alive()) return shot.dispose()
        shot.resize?.(...size)
        shot.setLevel?.(level)
        const eye = camera.clone()
        await warm(gl, shot.scene, eye, undefined, alive)
        shots.push(shot)
        it.shot = shot
      }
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
    /** Сцены для проверочных скриптов. */
    shots,
    /** Рисует кадр сам или отвечает false: пора прежней сцене. */
    render(time: number, dt: number) {
      if (replay.on) return false
      if (day.p > DAWN_END) {
        const shot = rest.find((x) => day.p >= x.from && day.p < x.to)?.shot
        if (!shot) return false
        hatch.enabled = false
        aim(shot, time, dt)
        shot.before?.(gl)
        composer.render(dt)
        return true
      }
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
      size = [Math.round(w * gl.getPixelRatio()), Math.round(h * gl.getPixelRatio())]
      shots.forEach((s) => s.resize?.(...size))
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
