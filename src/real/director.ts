import { BlendFunction, BloomEffect, EffectComposer, EffectPass, RenderPass } from 'postprocessing'
import { HalfFloatType, Vector2, Vector3, type PerspectiveCamera, type WebGLRenderer } from 'three'
import { clamp01, CROSS, day, replay, step } from '@/scene/progress'
import { loadPictures } from './assets'
import { CurtainEffect } from './curtain'
import { createDawn } from './dawn'
import { GateEffect } from './gate'
import { createLake, SUN_AZ } from './lake'
import { FilmEffect } from './lens'
import { mark } from './load'
import { createMorning } from './morning'
import { createNight } from './night'
import { createNoon } from './noon'
import { createReplay } from './replay'
import { warm, type Shot } from './shot'
import { WingEffect } from './wing'

export type Director = Awaited<ReturnType<typeof createDirector>>
/** Где рассвет уходит в траву: середина перехода и его полуширина. */
export const DAWN_END = 0.15
const HALF = 0.0095
const RAD = Math.PI / 180
/** Крыло закрыло кадр: утро сменяется днём. */
export const NOON = 0.279
/** Свет солнца залил кадр: день сменяется закатом. */
export const DUSK = 0.45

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
  // крыло беркута: свой проход, чтобы не платить за него весь день
  const wing = new WingEffect()
  const veil = new EffectPass(camera, wing)
  composer.addPass(hatch)
  composer.addPass(veil)
  veil.enabled = false
  composer.addPass(new EffectPass(camera, bloom, film))
  /** Остальной день: каждая сцена знает своё место и догружается по порядку. */
  const rest: { from: number; to: number; make: () => Promise<Shot>; shot?: Shot }[] = [
    { from: DAWN_END, to: NOON, make: () => createMorning(camera, phone) },
    { from: NOON, to: DUSK, make: () => createNoon(camera, phone) },
    { from: DUSK, to: CROSS, make: () => createLake(camera, phone) },
    { from: CROSS, to: 1.01, make: () => createNight(camera, phone) },
  ]
  const shots: Shot[] = [dawn]
  let again: Shot | undefined
  /** Сцена ещё не догрузилась: кадр закрыт травой, потом она расступается. */
  let cover = 0
  const now = gl.getDrawingBufferSize(new Vector2())
  let size: [number, number] = [now.x, now.y]
  let level = 0
  /** Вылет из юрты: 0–1, единица значит «уже на воле». */
  let intro = 1
  let rush = false
  let held = false

  /** День тонет в свете и из него же выходит вечернее солнце. */
  const ray = new Vector3()
  const dazzle = (p: number) => {
    const before = p < DUSK
    const k = before ? step(0.434, DUSK, p) : 1 - step(DUSK - 0.003, 0.472, p)
    if (k <= 0) return film.flood(0.5, 0.5, 0, 1)
    // узкий экран: свет заранее приходит туда, где потом стоит вечернее солнце
    if (before) ray.set(-0.55 + (camera.aspect < 1 ? 0.97 : 0.5) * k, camera.aspect < 1 ? 0.9 - 0.3 * k : 0.9, 0)
    else {
      ray.set(Math.sin(SUN_AZ * RAD) * 0.99, 0.14, -Math.cos(SUN_AZ * RAD)).add(camera.position).project(camera)
      ray.x = ray.x * 0.5 + 0.5
      ray.y = ray.y * 0.5 + 0.5
    }
    film.flood(ray.x, ray.y, 3.6 * k ** 1.6, 3.2 - 2.9 * k)
  }

  const aim = (shot: Shot, time: number, dt: number, p = day.p) => {
    if (view.mainScene !== shot.scene) view.mainScene = shot.scene
    const look = shot.aim(p, time, dt)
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
    film.panel = look.panel ?? 0
    film.foot = look.foot ?? 0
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
      const ready = async (shot: Shot) => {
        shot.resize?.(...size)
        shot.setLevel?.(level)
        await warm(gl, shot.scene, camera.clone(), undefined, alive)
        shots.push(shot)
      }
      const queue = [...rest]
      while (queue.length) {
        // первой идёт та сцена, где человек сейчас
        const here = queue.findIndex((x) => day.p >= x.from - 0.03 && day.p < x.to)
        const it = queue.splice(Math.max(0, here), 1)[0]!
        const shot = await it.make()
        if (it.to === NOON) wing.pictures = await loadPictures({ 'wing-a': 0.1, 'wing-s0': 0.02 }, phone)
        if (!alive()) return shot.dispose()
        await ready(shot)
        it.shot = shot
      }
      const last = await createReplay(camera, phone)
      if (!alive()) return last.dispose()
      await ready(last)
      again = last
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
    /** Готов ли ручной день. */
    canReplay: () => !!again,
    render(time: number, dt: number) {
      if (replay.on && again) {
        hatch.enabled = veil.enabled = false
        film.flood(0.5, 0.5, 0, 1)
        aim(again, time, dt)
        again.before?.(gl)
        composer.render(dt)
        return
      }
      if (day.p >= DAWN_END) {
        const shot = rest.find((x) => day.p >= x.from && day.p < x.to)?.shot
        cover = shot ? Math.max(0, cover - dt / 0.9) : 1
        const grass = Math.min(1 - cover / 2, clamp01((day.p - DAWN_END + HALF) / (2 * HALF)))
        if (!shot) {
          curtain.set(0.5, time)
          hatch.enabled = true
          veil.enabled = false
          film.flood(0.5, 0.5, 0, 1)
          aim(dawn, time, dt, DAWN_END)
          composer.render(dt)
          return
        }
        curtain.set(grass, time)
        hatch.enabled = grass < 1
        aim(shot, time, dt)
        veil.enabled = wing.set(day.p, camera)
        dazzle(day.p)
        shot.before?.(gl)
        composer.render(dt)
        return
      }
      if (intro < 1) {
        if (!held) intro = Math.min(1, intro + dt / (rush ? 0.35 : 2.7))
        gate.t = intro
      }
      const k = clamp01((day.p - DAWN_END + HALF) / (2 * HALF))
      curtain.set(k, time)
      hatch.enabled = intro < 1 || k > 0
      veil.enabled = false
      dazzle(0)
      aim(dawn, time, dt)
      composer.render(dt)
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
