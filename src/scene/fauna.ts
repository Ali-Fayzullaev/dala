import { Group, Vector3, type PerspectiveCamera } from 'three'
import { createAnimal, loadVat, type Animal } from './animals'
import type { MaterialKit } from './kit'
import { COWS, GRAZERS, MOUND, RIDGE, SHOAL, SLEEPER, WATER } from './layout'
import { clamp01, curve, lerp, step } from './progress'
import { createSplash } from './splash'
import { groundAt } from './terrain'

/** Масти: гнедая, вороная, соловая, рыжая, серая, буланая. Последнее число — светлота гривы. */
const COATS = [
  [0.2, 0.085, 0.035, 0],
  [0.045, 0.034, 0.034, 0],
  [0.52, 0.32, 0.13, 0.95],
  [0.3, 0.12, 0.04, 0.35],
  [0.36, 0.34, 0.33, 0.55],
  [0.42, 0.27, 0.12, 0],
  [0.15, 0.065, 0.032, 0],
  [0.24, 0.1, 0.04, 0],
] as const

const hash = (i: number) => {
  const s = Math.sin(i * 127.1 + 11.7) * 43758.5453
  return s - Math.floor(s)
}
const turnTo = (from: number, to: number, k: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k

type Horse = { x: number; z: number; v: number; yaw: number; walk: number; run: number; eat: number; off: number; row: number; size: number; pace: number }

/** Табун на гребне: идёт к своему месту, там пасётся, а от камеры уходит галопом. */
function createHerd(animal: Animal, count: number) {
  const { walk, gallop, eat, idle } = animal.clips as Record<string, { at: number; n: number; sec: number; speed: number }>
  const herd: Horse[] = Array.from({ length: count }, (_, i) => ({
    x: 0,
    z: 0,
    v: 1.2,
    yaw: -Math.PI / 2,
    walk: hash(i),
    run: hash(i + 40),
    eat: hash(i + 80),
    off: ((i + 0.5) / count - 0.5) * 30 + (hash(i + 5) - 0.5) * 2.4,
    row: (hash(i + 9) - 0.5) * 5,
    size: i % 5 === 3 ? 0.86 : 1.1 + hash(i + 3) * 0.14,
    pace: 0.92 + hash(i + 21) * 0.16,
  }))
  let started = false
  const centre = (p: number) => lerp(-9, -14, step(0.02, 0.1, p)) - 95 * step(0.108, 0.165, p)
  return (cam: PerspectiveCamera, p: number, dt: number) => {
    const c = centre(p)
    for (const h of herd) {
      if (!started) h.x = c + h.off + 15
      const goal = c + h.off
      const gap = goal - h.x
      const far = Math.abs(gap)
      const want = Math.sign(gap) * (far > 9 && p > 0.105 ? 9.5 : far > 26 ? 7 : Math.min(1.45, Math.max(0, far - 0.4) * 0.7)) * h.pace
      h.v += Math.max(-6 * dt, Math.min(6 * dt, want - h.v))
      h.x += h.v * dt
      const speed = Math.abs(h.v)
      // уходя, табун забирает вперёд от тропы
      h.z = RIDGE.z + h.row * 0.55 + Math.sin(h.x * 0.13 + h.row) * 0.7 - Math.max(0, -24 - h.x) * 0.5
      // вблизи лошадь выглядит моделью: держим её не ближе восьми метров от камеры
      const dx = h.x - cam.position.x
      const dz = h.z - cam.position.z
      const near = Math.hypot(dx, dz)
      const push = near < 8 ? 8 / Math.max(near, 0.5) : 1
      const x = cam.position.x + dx * push
      const z = cam.position.z + (dz > 0 ? dz : dz * push)
      if (speed > 0.15) h.yaw = turnTo(h.yaw, h.v < 0 ? -Math.PI / 2 : Math.PI / 2, 1 - Math.exp(-dt * 3))
      h.walk += (speed * dt) / (walk!.speed * walk!.sec * h.size)
      h.run += (speed * dt) / (gallop!.speed * gallop!.sec * h.size * 1.35)
      h.eat += dt / eat!.sec
      const y = groundAt(x, z)
      const slope = Math.atan2(groundAt(x + 0.7, z) - groundAt(x - 0.7, z), 1.4)
      const base = { x, y: y - 0.02, z, yaw: h.yaw, pitch: -slope * Math.sin(h.yaw), scale: h.size }
      if (speed > 2) animal.push({ ...base, a: walk!, pa: h.walk, b: gallop!, pb: h.run, mix: step(2, 3.4, speed) })
      else {
        // часть лошадей стоит с поднятой головой
        const rest = hash(h.off * 7) > 0.68 ? idle! : eat!
        animal.push({ ...base, a: rest, pa: h.eat, b: walk!, pb: h.walk, mix: step(0.08, 0.7, speed) })
      }
    }
    started = true
  }
}

/** Закат: табун скачет по отмели кругом, конец круга далеко за кадром. */
function createBathers(animal: Animal, splash: ReturnType<typeof createSplash>, count: number) {
  const gallop = animal.clips.gallop as { at: number; n: number; sec: number; speed: number }
  const V = 9.6
  const HALF = 38
  const size = (i: number) => (i % 5 === 3 ? 0.88 : 1.1 + hash(i + 3) * 0.14)
  // плотная группа впереди и отставшие следом
  const off = (i: number) => -(i < count * 0.65 ? i * 2.9 : i * 2.9 + 19) + (hash(i + 5) - 0.5) * 1.6
  const stride = gallop.speed * gallop.sec * 1.17 * 1.35
  splash.gait.value = [V, stride / V]
  let start = -1
  return (p: number, time: number) => {
    // при входе в кадр голова табуна уже у левого края
    if (start < 0) start = time
    const leave = step(0.594, 0.63, p) * 170
    for (let i = 0; i < count; i++) {
      const t = time - start
      const run = V * t + off(i) + 26
      const lap = ((run % (2 * HALF)) + 2 * HALF) % (2 * HALF)
      const x = SHOAL.x - HALF + lap + leave + Math.sin(t * 0.5 + i * 1.7) * 0.5
      const z = SHOAL.z + (hash(i + 9) - 0.5) * 6.4 + Math.sin(t * 0.36 + i) * 0.4
      const s = size(i)
      const pb = (V * t) / (gallop.speed * gallop.sec * s * 1.35) + hash(i + 40)
      const show = Math.abs(x - SHOAL.x) < 76
      splash.at[i]!.set(x, z, s, show ? 1 : 0)
      if (show) animal.push({ x, z, y: WATER - SHOAL.depth, yaw: Math.PI / 2 - 0.05 * Math.sin(t * 0.36 + i), scale: s, a: gallop, pa: pb })
    }
    return () => (start = -1)
  }
}

/** Заяц сидит на сурчине, поднимает голову, а потом зигзагом уходит от камеры. */
function runHare(hare: Animal, p: number, time: number) {
  const { idle, hop } = hare.clips
  const run = step(0.203, 0.262, p) * 58
  const at = (s: number) => ({ x: MOUND.x + s * 0.42 + Math.sin(s * 0.24) * 2.2 * clamp01(s / 8), z: MOUND.z - s * 0.93 })
  const a = at(run)
  const b = at(run + 0.4)
  const stride = 1.9
  const phase = run / stride
  const air = Math.abs(Math.sin(Math.PI * phase)) * 0.42 * clamp01(run * 2)
  const away = Math.atan2(b.x - a.x, b.z - a.z)
  const look = -0.7
  const watch = step(0.184, 0.194, p)
  // спокойный заяц щиплет траву: наклон вперёд, встревоженный выпрямляется
  const calm = 0.2 * (1 - watch) * (0.6 + 0.4 * Math.sin(time * 0.9))
  hare.push({
    x: a.x,
    z: a.z,
    y: groundAt(a.x, a.z) - 0.02 + air,
    yaw: turnTo(look, away, step(0, 1.6, run)),
    pitch: calm - watch * 0.16 * (1 - clamp01(run)) + Math.cos(Math.PI * 2 * phase) * 0.2 * clamp01(run),
    scale: 1.45,
    a: idle!,
    pa: watch > 0.5 ? 0.02 : time / idle!.sec,
    b: hop!,
    pb: phase,
    mix: clamp01(run * 1.5),
  })
}

const PASS_U = [0, 0.3, 0.5, 0.68, 0.8, 0.86, 0.92, 1]
const PASS_DIST = [62, 34, 16, 5.4, 1.9, 0.98, 0.98, 1.5]
const PASS_SIDE = [-17, -10, -5, -2, -0.8, 0.08, 0.5, 3.8]
const PASS_LIFT = [11, 7.5, 4.4, 1.9, 1.15, 0.95, 0.95, 1.2]
const fwd = new Vector3()
const right = new Vector3()
const up = new Vector3()
/** Беркут: сначала точка над хребтом, потом крыло закрывает кадр и уходит вправо. */
function flyEagle(eagle: Animal, cam: PerspectiveCamera, p: number, time: number) {
  const u = (p - 0.225) / 0.062
  cam.matrixWorld.extractBasis(right, up, fwd)
  fwd.negate()
  const at = (ys: number[]) => curve(PASS_U, ys, u)
  const pos = cam.position.clone().addScaledVector(fwd, at(PASS_DIST)).addScaledVector(right, at(PASS_SIDE)).addScaledVector(up, at(PASS_LIFT))
  const fly = eagle.clips.fly!
  const bank = step(0.5, 0.8, u)
  const glide = Math.max(step(0.2, 0.42, u), bank)
  const toCamera = Math.atan2(cam.position.x + right.x * 2 - pos.x, cam.position.z + right.z * 2 - pos.z)
  eagle.push({
    x: pos.x,
    y: pos.y,
    z: pos.z,
    yaw: turnTo(toCamera, Math.atan2(right.x, right.z), bank),
    pitch: 0.1 * (1 - bank),
    // в вираже крыло встаёт поперёк взгляда и закрывает кадр
    roll: lerp(0.14 * Math.sin(time * 0.7), 1.42, bank),
    scale: lerp(1.35, 2.5, bank),
    a: fly,
    pa: lerp(time * 0.95, Math.floor(time * 0.95) + 0.75, glide),
  })
}

function grazeCows(cow: Animal, time: number) {
  const { eat, idle } = cow.clips
  COWS.forEach((c, i) => {
    // иногда поднимает голову и осматривается
    const t = time * 0.045 + i * 0.43
    const up_ = step(0.62, 0.68, t % 1) * (1 - step(0.86, 0.93, t % 1))
    cow.push({ x: c.x, z: c.z, y: groundAt(c.x, c.z) - 0.03, yaw: c.yaw, scale: c.s, a: eat!, pa: time / eat!.sec + i * 0.37, b: idle!, pb: time / idle!.sec + i * 0.2, mix: up_, seed: i })
  })
}

/** Предвечерний гребень: кони пасутся, время от времени один поднимает голову и смотрит на озеро. */
function grazeHorses(horse: Animal, time: number) {
  const { eat, idle } = horse.clips
  GRAZERS.forEach((h, i) => {
    const t = (time * 0.05 + i * 0.37) % 1
    const up_ = step(0.55, 0.61, t) * (1 - step(0.84, 0.9, t))
    const yaw = h.yaw + 0.12 * Math.sin(time * 0.13 + i * 2)
    horse.push({ x: h.x, z: h.z, y: groundAt(h.x, h.z) - 0.03, yaw, scale: h.s, a: eat!, pa: time / eat!.sec + i * 0.29, b: idle!, pb: time / idle!.sec + i * 0.2, mix: up_ })
  })
}

/** Беркут высоко над гребнем: широкие круги, крылья почти неподвижны. */
function soar(eagle: Animal, time: number) {
  const a = time * 0.16
  const fly = eagle.clips.fly!
  const flap = step(0.72, 0.8, (time * 0.09) % 1) * (1 - step(0.92, 1, (time * 0.09) % 1))
  eagle.push({ x: 10 + Math.sin(a) * 20, y: 27 + Math.sin(time * 0.21) * 2, z: -318 + Math.cos(a) * 16, yaw: a + Math.PI / 2, roll: 0.42, scale: 2, a: fly, pa: 0.75, b: fly, pb: time * 0.9, mix: flap })
}

/** Ночь: лошадь спит стоя у двери, изредка поднимает голову. */
function sleep(horse: Animal, time: number) {
  const { rest, idle } = horse.clips
  const t = (time * 0.021) % 1
  const wake = step(0.8, 0.84, t) * (1 - step(0.92, 0.97, t))
  horse.push({ ...SLEEPER, y: groundAt(SLEEPER.x, SLEEPER.z) - 0.02, scale: 1.12, a: rest!, pa: (time * 0.35) / rest!.sec, b: idle!, pb: (time * 0.5) / idle!.sec, mix: wake })
}

export type Fauna = Awaited<ReturnType<typeof createFauna>>

export async function createFauna(kit: MaterialKit, horses: number) {
  const [horse, cow, hare, eagle] = await Promise.all(['horse', 'cow', 'hare', 'eagle'].map((n) => loadVat(`/models/${n}.vat`)))
  const all = {
    horse: createAnimal(kit, horse!, horses, 'HORSE', COATS),
    cow: createAnimal(kit, cow!, COWS.length, 'FUR'),
    hare: createAnimal(kit, hare!, 1, 'FUR'),
    eagle: createAnimal(kit, eagle!, 1, 'FEATHERS'),
  }
  const list = Object.values(all)
  const root = new Group()
  list.forEach((a) => root.add(a.mesh))
  const herd = createHerd(all.horse, horses)
  const splash = createSplash(kit, horses)
  const bathe = createBathers(all.horse, splash, horses)
  root.add(splash.mesh)
  let reset = () => {}
  return {
    root,
    update(cam: PerspectiveCamera, p: number, time: number, dt: number) {
      list.forEach((a) => a.begin())
      if (p < 0.3) herd(cam, p, dt)
      splash.mesh.visible = p > 0.545 && p < 0.628
      if (splash.mesh.visible) reset = bathe(p, time)
      else reset()
      if (p > 0.135 && p < 0.262) runHare(all.hare, p, time)
      if (p > 0.225 && p < 0.29) flyEagle(all.eagle, cam, p, time)
      if (p > 0.4 && p < 0.52) {
        grazeHorses(all.horse, time)
        soar(all.eagle, time)
      }
      if (p > 0.67 && p < 0.93) sleep(all.horse, time)
      if (p > 0.2 && p < 0.5) grazeCows(all.cow, time)
      list.forEach((a) => a.end())
    },
    dispose() {
      list.forEach((a) => a.dispose())
      splash.dispose()
    },
  }
}
