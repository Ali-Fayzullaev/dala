import { Mesh, Scene, Vector2, Vector3, type PerspectiveCamera } from 'three'
import { arc, chosen, curve, replay, step } from '@/scene/progress'
import { loadData, loadPictures } from './assets'
import { createCamp } from './camp'
import { createReal } from './kit'
import { DEEP, LAKE_FILES, REEDS } from './lake'
import { createMeadow } from './meadow'
import type { Shot } from './shot'
import { SHORE } from './shore'
import { createStars, createWhole, vistaUniforms } from './vista'
import { createWater } from './water'

const RAD = Math.PI / 180
const FOV = 42
const YAW = 14
/** Небо каждого часа: картинка, азимут и высота солнца, снятого в ней. */
const SKIES = [
  { pic: 'sky', az: -13, el: 5.8 },
  { pic: 'sky-mor', az: -45, el: 7.3 },
  { pic: 'sky-day', az: 0, el: 0 },
  { pic: 'sky-sun', az: 9, el: 2.1 },
] as const
const HOURS = [0, 0.12, 0.3, 0.5, 0.72, 0.88, 0.96, 1]
const table = (rows: readonly (readonly [number, number, number])[]) => (s: number) => [0, 1, 2].map((i) => curve(HOURS, rows.map((r) => r[i]!), s)) as [number, number, number]
const AMB = table([[0.5, 0.52, 0.62], [0.64, 0.68, 0.78], [0.95, 1.05, 1.25], [1.15, 1.25, 1.5], [0.95, 1, 1.15], [0.55, 0.5, 0.62], [0.16, 0.18, 0.27], [0.03, 0.047, 0.09]])
const SUN = table([[4.4, 2.2, 0.92], [6, 4.2, 2.5], [7.4, 6.2, 4.7], [8, 7.1, 5.6], [7.4, 5.8, 3.9], [5.6, 2.6, 1], [1.2, 0.4, 0.12], [0, 0, 0]])

/** «Прожить день ещё раз»: одно место у озера, солнце стоит под пальцем и ведёт за собой весь свет. */
export async function createReplay(camera: PerspectiveCamera, phone: boolean): Promise<Shot> {
  const [pics, data] = await Promise.all([loadPictures({ ...LAKE_FILES, sky: 0.06, 'sky-mor': 0.05, 'sky-day': 0.05 }, phone), loadData('stars.bin')])
  const kit = createReal({ ...pics }, { ground: SHORE, shade: 'float sunAt(vec3 p){ return 1.; }', dusk: true })
  const next = { value: pics['sky-mor']! }
  const blend = { value: 0 }
  const pan = { value: new Vector2() }
  Object.assign(kit.shared, { uSky2: next, uBlend: blend, uPan: pan, uLift2: { value: 0 } })
  const lift2 = (kit.shared as unknown as { uLift2: { value: number } }).uLift2
  const scene = new Scene()
  const look = { ridge: 'mnt', shade: 'mnt', row: { value: 0 }, turn: new Vector2(-1, 0), dim: { value: new Vector3(0.75, 1, 0.3) } }
  const deep = { value: DEEP }
  const water = createWater(kit, vistaUniforms(kit, look), deep)
  scene.add(createWhole(kit, look, deep, water.night), water.mesh)
  const stars = await createStars(kit, data, look, 1)
  scene.add(stars.mesh)
  const camp = await createCamp(kit, phone)
  scene.add(...camp.meshes)
  const reeds = await createMeadow(kit, phone ? 0.5 : 1, REEDS)
  reeds.layers.forEach((m, i) => (m.renderOrder = 400 + i * 10))
  scene.add(...reeds.layers)
  scene.updateMatrixWorld(true)
  const ray = new Vector3()
  return {
    scene,
    aim(_p, time, dt) {
      const s = replay.s
      const k = kit.shared
      camera.fov = camera.aspect < 1 ? 60 : FOV
      camera.position.set(-3, 2.4, -399)
      camera.rotation.set(0, -YAW * RAD, 0, 'YXZ')
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld(true)
      // солнце точно под пальцем
      const [x, y] = arc.point(s)
      ray.set(x * 2 - 1, 1 - y * 2, 0.5).unproject(camera).sub(camera.position).normalize()
      k.uSun.value.copy(ray)
      const az = Math.atan2(ray.x, -ray.z) / RAD
      const el = Math.asin(ray.y) / RAD
      const at = curve([0, 0.1, 0.17, 0.27, 0.36, 0.64, 0.8, 1], [0, 0.12, 0.88, 1.1, 2, 2, 3, 3], s)
      const i = Math.min(2, Math.floor(at))
      const [a, b] = [SKIES[i]!, SKIES[i + 1]!]
      k.uSky.value = pics[a.pic]
      next.value = pics[b.pic]!
      blend.value = step(0, 1, at - i)
      const low = (v: number) => Math.max(-6, Math.min(9, v)) * RAD
      pan.value.set(a.el ? (az - a.az) * RAD : 0, b.el ? (az - b.az) * RAD : 0)
      k.uLift.value = a.el ? low(el - a.el) : 0
      lift2.value = b.el ? low(el - b.el) : 0
      const night = step(0.95, 0.995, s)
      k.uTime.value = time
      k.uAmb.value.set(...AMB(s))
      k.uLight.value.set(...SUN(s))
      k.uMist.value = curve([0, 0.3, 0.7, 0.9, 1], [0.8, 0.2, 0.15, 0.7, 0], s)
      water.night.value = night
      // дорожка на воде загорается, когда солнце вышло над хребтом
      const ridge = curve([-30, -5, 30], [8.4, 5, 3.2], az)
      water.glint.value = 0.1 + 0.9 * step(ridge - 1.4, ridge + 0.6, el)
      stars.show.value = night
      look.row.value = step(0.1, 0.4, s)
      camp.update(chosen.i, curve([0, 0.2, 0.75, 0.92, 0.97, 1], [0.4, 0, 0, 0.8, 0.6, 0.25], s))
      reeds.cull(camera.position.z)
      reeds.touch(camera, dt)
      return { exposure: Math.exp(curve([0, 0.15, 0.4, 0.7, 0.9, 0.96, 1], [0.5, 0.48, 0.5, 0.5, 0.52, 1.1, 2.6].map(Math.log), s)) }
    },
    before: (gl) => water.reflect(gl, scene, camera),
    resize(w, h) {
      water.resize(w, h)
      stars.px.value = h
    },
    dispose() {
      water.dispose()
      camp.dispose()
      reeds.dispose()
      scene.children.forEach((o) => o instanceof Mesh && o.geometry.dispose())
      kit.dispose()
    },
  }
}
