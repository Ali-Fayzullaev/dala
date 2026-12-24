import { Mesh, Scene, Vector2, Vector3, type PerspectiveCamera } from 'three'
import { clamp01, curve, lerp, step } from '@/scene/progress'
import { loadPictures } from './assets'
import { createLand } from './backdrop'
import { createReal } from './kit'
import { createMeadow, type Plan } from './meadow'
import { createPlate } from './plate'
import { createRig } from './rig'
import type { Shot } from './shot'
import { createVista } from './vista'

const RAD = Math.PI / 180
const FILES = { 'sky-day': 0.05, 'mnt-a': 0.18, 'noon-s0': 0.09, 'grass-a': 1.1, 'grass-s0': 0.3, ground: 0.5, build: 1.5, cow: 0.05 }
const SUN: [number, number] = [-106, 36]
/** Поляна, где собирают юрту. */
const YARD = { x: 2.7, z: -31 }
/** Карточка снята с 17 метров: x −5.5…6.3, y −.75…4.15. */
const BOX = { w: 11.8, h: 4.9, dx: 0.4, dy: 1.7 }
const CAMP = [
  { x: -17, z: -74 },
  { x: 20, z: -88 },
  { x: 33, z: -79 },
]
const COWS = [
  { x: -8.5, z: -58, k: 0 },
  { x: -5.2, z: -61, k: 1 },
  { x: 13.8, z: -66, k: 0 },
  { x: -23, z: -97, k: 1 },
]
const groundAt = (x: number, z: number) => {
  const g = (a: number) => Math.exp(-a * a)
  const flat = 1 - g((x - YARD.x) / 11) * g((z - YARD.z + 1) / 11)
  return flat * (0.3 * Math.sin(x * 0.05 + 2.1) * Math.cos(z * 0.047 + 0.3) + 0.12 * Math.sin(x * 0.12 - z * 0.08) + 0.04 * Math.sin(x * 0.45 + z * 0.36)) + 2.6 * g((z + 130) / 40) * g((x - 40) / 70)
}
const GROUND = /* glsl */ `
float ga(float a){ return exp(-a*a); }
float ground(vec2 q){ float x = q.x, z = q.y;
  return (1. - ga((x - ${YARD.x.toFixed(2)})/11.)*ga((z + ${(1 - YARD.z).toFixed(2)})/11.))*(.3*sin(x*.05+2.1)*cos(z*.047+.3) + .12*sin(x*.12-z*.08) + .04*sin(x*.45+z*.36)) + 2.6*ga((z+130.)/40.)*ga((x-40.)/70.); }`
/** Тени кучевых облаков идут по долине. Поляна всё время на солнце. */
const SHADE = /* glsl */ `
float sunAt(vec3 p){
  float n = vn(p.xz*vec2(.008, .011) + vec2(-uTime*.016, uTime*.006) + 11.)*.75 + vn(p.xz*.031 - uTime*.02)*.25;
  vec2 d = (p.xz - vec2(${YARD.x.toFixed(2)}, ${YARD.z.toFixed(2)}))/22.;
  return mix(mix(.16, 1., smoothstep(.34, .48, n)), 1., exp(-dot(d, d)));
}`
const KEYS = [
  [0.268, 0.6, 1.7, -3.2, 1.5, 3.6, 44],
  [0.29, 0.5, 1.68, -5.5, 1.5, 3.4, 44],
  [0.33, 0.1, 1.62, -9.4, 2.5, 3, 44],
  [0.38, -0.7, 1.6, -13, 5, 3.4, 44],
  [0.425, -1.3, 1.62, -14.6, 6.5, 3.8, 44],
  [0.462, -2.6, 2.3, -17.5, 3, 5.5, 45],
]
const PLAN: Plan = {
  ground: groundAt,
  belts: [
    [0, -26, 13, 0.03, 0.72],
    [-26, -52, 4, 0.2, 0.85],
    [-52, -95, 1.7, 0.5, 0.95],
    [-95, -180, 0.8, 0.85, 1.1],
    [-180, -290, 0.2, 1, 1.3],
  ],
  half: (z) => 3 + (4 - z) * 0.82,
  cuts: [-150, CAMP[1]!.z, CAMP[2]!.z, CAMP[0]!.z, -52, YARD.z - 0.4, -24, -16],
  near: 6,
  yurts: [YARD, ...CAMP],
  stipa: 0.6,
  face: 0.6,
  // сложенный войлок лежит на вытоптанной земле
  bare: (x, z) => Math.abs(z - YARD.z - 0.8) < 2.4 && Math.abs(x - YARD.x - 0.4) < 6.4,
}

/** День: юрту собирают по частям, в долине пасётся скот. Уходит в свет солнца. */
export async function createNoon(camera: PerspectiveCamera, phone: boolean): Promise<Shot> {
  const pics = await loadPictures(FILES, phone)
  const kit = createReal({ ...pics, sky: pics['sky-day'] }, { ground: GROUND, shade: SHADE })
  const scene = new Scene()
  const put = (m: Mesh, order: number) => {
    m.renderOrder = order
    scene.add(m)
  }
  put(createVista(kit, { ridge: 'mnt', shade: 'noon', row: { value: 1 }, turn: new Vector2(1, 0.3), dim: { value: new Vector3(0.9, 0.9, 0.05) } }), -10)
  put(createLand(kit, groundAt, 1.5), -5)
  const meadow = await createMeadow(kit, phone ? 0.42 : 1, PLAN)
  scene.add(...meadow.layers)
  const sheet = { pic: 'build', cols: 6, rows: 8, w: BOX.w, h: BOX.h, gain: 6 }
  const order = (z: number) => PLAN.cuts.filter((c) => c < z - 0.05).length * 10 + 5
  const yurt = createPlate(kit, { ...sheet, at: [YARD.x + BOX.dx, groundAt(YARD.x, YARD.z) + BOX.dy, YARD.z] })
  put(yurt.mesh, 58)
  CAMP.forEach((c) => put(createPlate(kit, { ...sheet, k: 47, at: [c.x + BOX.dx, groundAt(c.x, c.z) + BOX.dy - 0.1, c.z] }).mesh, order(c.z) - 6))
  COWS.forEach((c) => put(createPlate(kit, { pic: 'cow', cols: 2, w: 3.2, h: 1.9, gain: 6, k: c.k, at: [c.x, groundAt(c.x, c.z) + 0.83, c.z] }).mesh, order(c.z) - 6))
  const rig = createRig(KEYS, { floor: groundAt })
  scene.updateMatrixWorld(true)
  return {
    scene,
    aim(p, time, dt) {
      const tall = clamp01((1.25 - camera.aspect) / 0.7)
      rig(camera, p, time, (tilt, fov) => [tilt + 1.5 * tall, fov + 15 * tall])
      if (tall) {
        // узкий экран: юрта посередине
        camera.rotation.y = lerp(camera.rotation.y, -Math.atan2(YARD.x - camera.position.x, camera.position.z - YARD.z), tall)
        camera.updateMatrixWorld(true)
      }
      const s = kit.shared
      s.uTime.value = time
      const [az, el] = [SUN[0] * RAD, SUN[1] * RAD]
      s.uSun.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el))
      s.uLift.value = 0
      s.uAmb.value.set(1.15, 1.25, 1.5)
      s.uLight.value.set(8, 7.1, 5.6)
      s.uMist.value = 0.1
      const k = curve([0.29, 0.33, 0.38, 0.428], [0, 14, 33, 47], p)
      const i = Math.min(46, Math.floor(k))
      yurt.cell.set(i, i + 1, step(0.25, 0.75, k - i), 1)
      meadow.cull(camera.position.z)
      meadow.touch(camera, dt)
      return { exposure: 0.36 }
    },
    setLevel: (n) => meadow.thin([1, 0.66, 0.4][n]!),
    dispose() {
      meadow.dispose()
      scene.children.forEach((o) => o instanceof Mesh && o.geometry.dispose())
      kit.dispose()
    },
  }
}
