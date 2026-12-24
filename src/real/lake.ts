import { Mesh, Scene, Vector2, Vector3, type PerspectiveCamera } from 'three'
import { chosen, clamp01, CROSS, curve, lerp, step } from '@/scene/progress'
import { loadData, loadPictures } from './assets'
import { createCamp } from './camp'
import { createHerd, type Horse } from './herd'
import { createReal } from './kit'
import { createRig } from './rig'
import type { Shot } from './shot'
import { createStars, createVista, vistaUniforms } from './vista'
import { createMeadow, type Plan } from './meadow'
import { SHORE, shoreAt } from './shore'
import { createWater } from './water'

const RAD = Math.PI / 180
export const LAKE_FILES = { 'sky-sun': 0.05, 'mnt-a': 0.18, 'mnt-s0': 0.06, milky: 0.15, 'grass-a': 1.1, 'grass-s0': 0.3, ground: 0.5, 'yurts-a': 0.1, 'yurts-s0': 0.02 }
export const SUN_AZ = 13
/** Хребет рассвета, увиденный с другой стороны долины: зеркально и чуть повёрнут. */
export const TURN = new Vector2(-1, 0)
/** Воздух ночи: им же подсвечены горы и вода. */
export const DEEP = new Vector3(0.016, 0.026, 0.052)
const KEYS = [
  [0.45, -3, 2.5, -398, 15, 2.6, 38],
  [0.5, -1.6, 2.3, -401.5, 14, 1.6, 37],
  [0.56, 1.4, 1.9, -409, 11, 1.2, 38],
  [0.605, 3, 1.5, -415, 8, 0.6, 42],
  [CROSS, 3, 0.14, -424, 8, -29, 46],
]
/** Камыш и трава на ближнем берегу: рамка первого кадра. */
export const REEDS: Plan = {
  ground: shoreAt,
  belts: [
    [-396, -407, 22, 0.05, 1.05],
    [-403, -408.6, 26, 0, 1.5],
  ],
  half: (z) => 9 + (-396 - z) * 1.1,
  cuts: [-405],
  near: 0,
  stipa: 0.5,
  bare: (x, z) => shoreAt(x, z) < -0.3 || Math.abs(x + 1.4 - (z + 402) * -0.28) < 0.7 + Math.max(0, -z - 402) * 0.5,
}
const SHOAL_Z = -431
/** Секунды бега: первый конь у правого края узкого кадра; последний вышел за левый. */
const NEAR = 2.2
const GONE = 11
const GONE_WIDE = 13
const run = (x: number, dz: number, size: number, coat: number, phase: number): Horse => ({ x, z: SHOAL_Z + dz, size, coat, gait: 'canter', phase })
const HERD: Horse[] = [run(0, 0, 1.04, 1, 0.1), run(2.7, -1.3, 1, 0, 0.52), run(4.6, 0.7, 0.97, 2, 0.8), run(7.4, -0.5, 1.05, 0, 0.3), run(8.8, 1.2, 0.72, 2, 0.05), run(10.8, -1.7, 1, 4, 0.66), run(13, 0.3, 1.02, 3, 0.4), run(15.6, -0.9, 0.98, 1, 0.9), run(19.4, 0.5, 1.03, 0, 0.22), run(21.6, -1.1, 0.95, 2, 0.58)]
const mix3 = (a: readonly number[], b: readonly number[], k: number) => a.map((v, i) => lerp(v, b[i]!, k)) as [number, number, number]

/** Узкий экран: кадр шире по высоте, у воды смотрим круче. Одинаково по обе стороны воды. */
export const tallTune = (cam: PerspectiveCamera, p: number) => (tilt: number, fov: number): [number, number] => {
  // цены стоят на воде под табуном: горизонт на это время уходит вверх
  const low = step(0.505, 0.54, p) * (1 - step(0.6, 0.63, p))
  if (cam.aspect >= 1) return [tilt - 7.5 * low, fov]
  const steep = tilt * (1 + 0.3 * clamp01((Math.abs(tilt) - 10) / 19))
  return [steep - 8 * step(0.51, 0.545, p) * (1 - step(0.6, 0.63, p)), fov * 1.42]
}

/** Закат над озером. К середине дня камера ныряет к воде, и отражение становится ночным небом. */
export async function createLake(camera: PerspectiveCamera, phone: boolean): Promise<Shot> {
  const [pics, stars] = await Promise.all([loadPictures({ ...LAKE_FILES, 'gallop-a': 0.29, 'gallop-s0': 0.07 }, phone), loadData('stars.bin')])
  const kit = createReal({ ...pics, sky: pics['sky-sun'] }, { ground: SHORE, shade: 'float sunAt(vec3 p){ return 1.; }' })
  const scene = new Scene()
  const look = { ridge: 'mnt', shade: 'mnt', row: { value: 0 }, turn: TURN, dim: { value: new Vector3(0.55, 1, 0.3) } }
  const deep = { value: DEEP }
  scene.add(createVista(kit, look))
  const water = createWater(kit, vistaUniforms(kit, look), deep)
  scene.add(water.mesh)
  const under = await createStars(kit, stars, look, -1)
  scene.add(under.mesh)
  const camp = await createCamp(kit, phone)
  scene.add(...camp.meshes)
  const reeds = await createMeadow(kit, phone ? 0.5 : 1, REEDS)
  reeds.layers.forEach((m, i) => (m.renderOrder = 400 + i * 10))
  scene.add(...reeds.layers)
  const clock = { value: 0 }
  const herd = createHerd(kit, { atlas: 'gallop', cols: 5, rows: 4, list: HERD, way: { from: 25, length: 400, shift: 0 }, spray: true, clock })
  herd.forEach((m, i) => {
    m.renderOrder = 300 + i
    m.layers.enable(1)
    scene.add(m)
  })
  let chase = 0
  let last = 0
  const rig = createRig(KEYS, { still: (p) => Math.min(1, Math.abs(p - CROSS) / 0.03) })
  scene.updateMatrixWorld(true)
  return {
    scene,
    aim(p, time, dt) {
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
      // табун вступает, когда камера выходит на воду, и дальше бежит своим ходом
      const tall = camera.aspect < 1
      if (p < 0.5) chase = 0
      // узкий кадр видит полосу в десять метров: табун уже у его края
      else if (chase > 0 || p > 0.515) chase = Math.max(chase, tall ? NEAR : 0) + dt
      // долго читали цены, и табун ушёл: на прощание проходит ещё раз
      if (p > 0.578 && last <= 0.578 && chase > (tall ? GONE : GONE_WIDE)) chase = tall ? NEAR + 0.7 : 1.2
      last = p
      clock.value = chase
      herd.forEach((m) => (m.visible = chase > 0 && p < 0.634))
      reeds.cull(camera.position.z)
      reeds.touch(camera, dt)
      camp.update(chosen.i, 0.55 + 0.45 * k)
      // отражение гаснет до ночи раньше, чем камера коснётся воды
      water.night.value = step(0.618, 0.642, p)
      water.calm.value = 1 - step(0.612, 0.646, p)
      under.show.value = step(0.628, 0.646, p)
      const prices = step(0.495, 0.525, p) * (1 - step(0.595, 0.62, p))
      water.quiet.value = tall ? prices : 0
      // выдержка растёт вслед за темнотой, а не раньше неё
      return { exposure: lerp(0.4, 0.5, k) * Math.pow(5.2, step(0.624, 0.646, p) ** 1.5), foot: prices }
    },
    before: (gl) => water.reflect(gl, scene, camera),
    resize(w, h) {
      water.resize(w, h)
      under.px.value = h
    },
    dispose() {
      water.dispose()
      reeds.dispose()
      camp.dispose()
      scene.children.forEach((o) => o instanceof Mesh && o.geometry.dispose())
      kit.dispose()
    },
  }
}
