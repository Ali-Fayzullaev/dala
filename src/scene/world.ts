import { Group, Vector3, type PerspectiveCamera } from 'three'
import { applyCamera, look } from './camera'
import { applyDaylight, createShared } from './daylight'
import { createGrass } from './grass'
import { createKit } from './kit'
import { createLand } from './land'
import { createLetters } from './letters'
import { createMist } from './mist'
import { createMountains, veil } from './mountains'
import { clamp01, day, pointer } from './progress'
import { createSky } from './sky'
import { groundAt } from './terrain'
import type { Variant } from './variants'

export type World = ReturnType<typeof createWorld>

export function createWorld(v: Variant, density: number) {
  const shared = createShared(v)
  const kit = createKit(v, shared)
  const sky = createSky(kit)
  const land = createLand(kit)
  const mountains = createMountains(kit)
  const letters = createLetters(kit)
  const mist = createMist(kit)
  const grass = createGrass(kit, density)
  const root = new Group()
  root.add(mountains.root, letters.root, mist.root, land.root, grass.root, sky)
  // всё уже в мировых координатах, пересчитывать матрицы каждый кадр незачем
  root.updateMatrixWorld(true)

  const sway = { x: 0, y: 0 }
  const ray = new Vector3()
  const ptr = { x: 0, z: 0, on: 0 }

  /** Точка земли под курсором: короткий шаг вдоль луча. */
  const trace = (cam: PerspectiveCamera) => {
    ray.set(pointer.x, pointer.y, 0.5).unproject(cam).sub(cam.position).normalize()
    for (let d = 0.8; d < 34; d *= 1.09) {
      const x = cam.position.x + ray.x * d
      const z = cam.position.z + ray.z * d
      if (cam.position.y + ray.y * d < groundAt(x, z, v.terrain) + 0.35) return { x, z }
    }
    return null
  }

  return {
    root,
    shared,
    update(cam: PerspectiveCamera, time: number, dt: number, visible: boolean) {
      root.visible = visible
      const p = day.p
      const k = 1 - Math.exp(-dt * 2.6)
      sway.x += (pointer.x * pointer.on - sway.x) * k
      sway.y += (pointer.y * pointer.on - sway.y) * k
      shared.uTime.value = time
      applyDaylight(shared, v, p)
      applyCamera(cam, v, p, time, sway)
      grass.follow(look.x, look.z, look.dx, look.dz)
      letters.setVeil(veil(p))
      letters.root.visible = veil(p) < 0.995
      // на узком экране слово должно помещаться целиком
      const away = Math.abs(v.letters.z - cam.position.z)
      const half = Math.tan((cam.fov * Math.PI) / 360) * cam.aspect * away
      const fit = Math.min(1, (half * 1.72) / (letters.width * v.letters.height))
      const size = v.letters.height * fit
      letters.root.scale.setScalar(size)
      // чем уже экран, тем ближе слово к середине взгляда
      const wide = clamp01((cam.aspect - 0.7) / 0.8)
      const centre = cam.position.x + (look.dx / -look.dz) * away
      letters.root.position.x = centre + (v.letters.x - centre) * wide
      // слово уходит за гребень, пока камера снижается к траве
      letters.root.position.y = v.letters.y - veil(p) * size * 1.22
      letters.root.updateMatrixWorld(true)

      const hit = pointer.on ? trace(cam) : null
      const kp = 1 - Math.exp(-dt * 7)
      if (hit) {
        if (ptr.on < 0.02) Object.assign(ptr, hit)
        ptr.x += (hit.x - ptr.x) * kp
        ptr.z += (hit.z - ptr.z) * kp
      }
      ptr.on += ((hit ? 1 : 0) - ptr.on) * (1 - Math.exp(-dt * 3))
      shared.uPtr.value.set(ptr.x, ptr.z, 0, ptr.on)
    },
    dispose() {
      ;[land, mountains, letters, mist, grass].forEach((o) => o.dispose())
      sky.geometry.dispose()
      kit.dispose()
    },
  }
}
