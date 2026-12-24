import { Group, Vector3, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three'
import { applyCamera, look, shoreCamera } from './camera'
import { applyDaylight, clocks, createShared } from './daylight'
import { createFauna } from './fauna'
import { createGrass } from './grass'
import { createHearth } from './hearth'
import { createKit } from './kit'
import { createLand } from './land'
import { WORD } from './layout'
import { createLetters } from './letters'
import { createMist } from './mist'
import { createMountains, veil } from './mountains'
import { pace } from './pace'
import { arc, clamp01, CROSS, day, pointer, replay, step } from './progress'
import { createProps } from './props'
import { createSky } from './sky'
import { createTiger } from './tiger'
import { createWater } from './water'
import { createYurts } from './yurt'
import { bakeGround, groundAt } from './terrain'

export type World = Awaited<ReturnType<typeof createWorld>>

export async function createWorld(density: number, horses: number) {
  const ground = await bakeGround()
  const shared = createShared(ground)
  const kit = createKit(shared)
  const sky = createSky(kit)
  await pace()
  const land = createLand(kit)
  const mountains = await createMountains(kit)
  const letters = createLetters(kit)
  const mist = createMist(kit)
  await pace()
  const grass = createGrass(kit, density)
  await pace()
  const yurts = createYurts(kit)
  const fauna = await createFauna(kit, horses)
  const water = createWater(kit)
  const props = createProps(kit)
  const hearth = createHearth(kit, yurts.ornament, yurts.homeFloor)
  const tiger = await createTiger(kit)
  const root = new Group()
  root.add(mountains.root, letters.root, mist.root, land.root, grass.root, yurts.root, fauna.root, props.root, hearth.root, tiger.root, water.mesh, sky)
  // всё уже в мировых координатах, пересчитывать матрицы каждый кадр незачем
  root.updateMatrixWorld(true)

  const sway = { x: 0, y: 0 }
  const ray = new Vector3()
  const held = new Vector3()
  let height = 768
  let level = 0
  let size: [number, number] = [1366, 768]
  const ptr = { x: 0, z: 0, on: 0 }

  /** Точка земли под курсором: короткий шаг вдоль луча. */
  const trace = (cam: PerspectiveCamera) => {
    ray.set(pointer.x, pointer.y, 0.5).unproject(cam).sub(cam.position).normalize()
    for (let d = 0.8; d < 34; d *= 1.09) {
      const x = cam.position.x + ray.x * d
      const z = cam.position.z + ray.z * d
      if (cam.position.y + ray.y * d < groundAt(x, z) + 0.35) return { x, z }
    }
    return null
  }

  const placeLetters = (cam: PerspectiveCamera, p: number) => {
    const v = veil(p)
    letters.root.visible = v < 0.995
    if (!letters.root.visible) return
    letters.setVeil(v)
    // на узком экране слово должно помещаться целиком
    const away = Math.abs(WORD.z - cam.position.z)
    const half = Math.tan((cam.fov * Math.PI) / 360) * cam.aspect * away
    const size = WORD.height * Math.min(1, (half * 1.72) / (letters.width * WORD.height))
    letters.root.scale.setScalar(size)
    // чем уже экран, тем ближе слово к середине взгляда
    const wide = clamp01((cam.aspect - 0.7) / 0.8)
    const centre = cam.position.x + (look.dx / -look.dz) * away
    // слово уходит за гребень, пока камера снижается к траве
    letters.root.position.set(centre + (WORD.x - centre) * wide, WORD.y - v * size * 1.4, WORD.z)
    letters.root.updateMatrixWorld(true)
  }

  const touchGrass = (cam: PerspectiveCamera, dt: number) => {
    const hit = pointer.on ? trace(cam) : null
    const k = 1 - Math.exp(-dt * 7)
    if (hit) {
      if (ptr.on < 0.02) Object.assign(ptr, hit)
      ptr.x += (hit.x - ptr.x) * k
      ptr.z += (hit.z - ptr.z) * k
    }
    ptr.on += ((hit ? 1 : 0) - ptr.on) * (1 - Math.exp(-dt * 3))
    shared.uPtr.value.set(ptr.x, ptr.z, 0, ptr.on)
  }

  return {
    root,
    shared,
    resize(w: number, h: number) {
      height = h
      size = [w, h]
      water.resize(w, h, horses > 5 && level === 0, [0.5, 0.4, 0.3][level])
    },
    /** 0 полная красота, 1 и 2 — меньше травы и мягче отражение. */
    setLevel(n: number) {
      level = n
      grass.thin([1, 0.62, 0.36][n]!)
      this.resize(...size)
    },
    /** Снимок зеркального мира. Делается до основного кадра и только пока озеро видно. */
    reflect(gl: WebGLRenderer, scene: Scene, cam: PerspectiveCamera) {
      if (!water.mesh.visible) return
      const hour = replay.on ? arc.time(replay.s) : 0
      const { above, below } = replay.on ? { above: hour, below: hour } : clocks(day.p)
      const sun = replay.on ? held : undefined
      grass.root.visible = false
      applyDaylight(shared, below, sun)
      water.reflect(gl, scene, cam, !replay.on && day.p > 0.638 && day.p < CROSS)
      applyDaylight(shared, above, sun)
      grass.root.visible = true
    },
    update(cam: PerspectiveCamera, time: number, dt: number) {
      // пока человек ведёт солнце, долина живёт как на закате: табун на отмели, юрты на косе
      const p = replay.on ? 0.575 : day.p
      const k = 1 - Math.exp(-dt * 2.6)
      sway.x += (pointer.x * pointer.on - sway.x) * k
      sway.y += (pointer.y * pointer.on - sway.y) * k
      shared.uTime.value = time
      water.mesh.visible = p > 0.44 && p < 0.925
      // к моменту перехода вода становится чистым зеркалом
      water.calm.value = p < CROSS ? 1 - step(0.632, CROSS - 0.002, p) : 1
      if (replay.on) {
        shoreCamera(cam, time, sway)
        // солнце встаёт точно под палец
        const [x, y] = arc.point(replay.s)
        held.set(x * 2 - 1, 1 - y * 2, 0.5).unproject(cam).sub(cam.position).normalize()
        applyDaylight(shared, arc.time(replay.s), held)
      } else {
        applyDaylight(shared, clocks(p).above)
        applyCamera(cam, p, time, sway)
      }
      grass.follow(look.x, look.z, look.dx, look.dz)
      placeLetters(cam, p)
      fauna.update(cam, p, time, dt)
      yurts.update(cam, p, shared.uNight.value)
      hearth.update(p, time)
      tiger.update(p, time, height, hearth.camp, cam.aspect)
      touchGrass(cam, dt)
    },
    dispose() {
      ;[land, mountains, letters, mist, grass, yurts, fauna, props, hearth, tiger, water].forEach((o) => o.dispose())
      sky.geometry.dispose()
      ground.dispose()
      kit.dispose()
    },
  }
}
