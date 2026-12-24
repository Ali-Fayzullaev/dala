import { Mesh, Scene, Vector2, Vector3, type PerspectiveCamera } from 'three'
import { clamp01, CROSS, curve, lerp, step } from '@/scene/progress'
import { loadData, loadPictures } from './assets'
import { createReal } from './kit'
import { createRig } from './rig'
import type { Shot } from './shot'
import { createStars, createVista, vistaUniforms } from './vista'
import { createWater } from './water'

const RAD = Math.PI / 180
export const LAKE_FILES = { 'sky-sun': 0.05, 'mnt-a': 0.18, 'mnt-s0': 0.06, milky: 0.15 }
export const SUN_AZ = 13
/** Хребет рассвета, увиденный с другой стороны долины: зеркально и чуть повёрнут. */
export const TURN = new Vector2(-1, 0)
/** Воздух ночи: им же подсвечены горы и вода. */
export const DEEP = new Vector3(0.016, 0.026, 0.052)
const KEYS = [
  [0.45, -4, 2.6, -396, 13, 3.4, 46],
  [0.5, -2.5, 2.4, -400, 10, 2, 46],
  [0.56, 1.5, 1.9, -408, 8, 1.4, 44],
  [0.605, 3, 1.5, -415, 8, 1, 44],
  [CROSS, 3, 0.14, -424, 8, -29, 46],
]
const mix3 = (a: readonly number[], b: readonly number[], k: number) => a.map((v, i) => lerp(v, b[i]!, k)) as [number, number, number]

/** Узкий экран: кадр выше, у воды смотрим круче. Одинаково по обе стороны воды. */
export const tallTune = (cam: PerspectiveCamera, p: number) => (tilt: number, fov: number): [number, number] => {
  if (cam.aspect >= 1) return [tilt, fov]
  const steep = tilt * (1 + 0.3 * clamp01((Math.abs(tilt) - 10) / 19))
  return [steep - 8 * step(0.51, 0.545, p) * (1 - step(0.6, 0.63, p)), fov * 1.42]
}

/** Закат над озером. К середине дня камера ныряет к воде, и отражение становится ночным небом. */
export async function createLake(camera: PerspectiveCamera, phone: boolean): Promise<Shot> {
  const [pics, stars] = await Promise.all([loadPictures(LAKE_FILES, phone), loadData('stars.bin')])
  const kit = createReal({ ...pics, sky: pics['sky-sun'] }, { ground: 'float ground(vec2 q){ return 0.; }', shade: 'float sunAt(vec3 p){ return 1.; }' })
  const scene = new Scene()
  const look = { ridge: 'mnt', shade: 'mnt', row: { value: 0 }, turn: TURN, dim: { value: new Vector3(0.55, 1, 0.3) } }
  const deep = { value: DEEP }
  scene.add(createVista(kit, look))
  const water = createWater(kit, vistaUniforms(kit, look), deep)
  scene.add(water.mesh)
  const under = await createStars(kit, stars, look, -1)
  scene.add(under.mesh)
  const rig = createRig(KEYS, { still: (p) => Math.min(1, Math.abs(p - CROSS) / 0.03) })
  scene.updateMatrixWorld(true)
  return {
    scene,
    aim(p, time) {
      rig(camera, p, time, tallTune(camera, p))
      const s = kit.shared
      const el = curve([0.45, 0.6, 0.65], [8.2, 4.9, 4.3], p)
      const k = clamp01((p - 0.45) / 0.17)
      s.uTime.value = time
      s.uSun.value.set(Math.sin(SUN_AZ * RAD) * Math.cos(el * RAD), Math.sin(el * RAD), -Math.cos(SUN_AZ * RAD) * Math.cos(el * RAD))
      s.uLift.value = (el - 2.1) * RAD
      s.uAmb.value.set(...mix3([0.62, 0.58, 0.72], [0.34, 0.3, 0.44], k))
      s.uLight.value.set(...mix3([6, 3.4, 1.6], [5.2, 2, 0.7], k))
      s.uMist.value = 0.7
      // отражение гаснет до ночи раньше, чем камера коснётся воды
      water.night.value = step(0.618, 0.642, p)
      water.calm.value = 1 - step(0.612, 0.646, p)
      under.show.value = step(0.628, 0.646, p)
      return { exposure: lerp(lerp(0.4, 0.5, k), 2.6, step(0.615, 0.644, p)) }
    },
    before: (gl) => water.reflect(gl, scene, camera),
    resize(w, h) {
      water.resize(w, h)
      under.px.value = h
    },
    dispose() {
      water.dispose()
      scene.children.forEach((o) => o instanceof Mesh && o.geometry.dispose())
      kit.dispose()
    },
  }
}
