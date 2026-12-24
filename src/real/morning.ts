import { Mesh, Scene, Vector2, Vector3, type PerspectiveCamera } from 'three'
import { clamp01, curve, lerp, step } from '@/scene/progress'
import { loadPictures } from './assets'
import { createLand, createMist } from './backdrop'
import { createReal } from './kit'
import { createMeadow, type Plan } from './meadow'
import { createRig } from './rig'
import type { Shot } from './shot'
import { createSprite } from './sprite'
import { createVista } from './vista'
import { WING, wingAt } from './wing'

const RAD = Math.PI / 180
const FILES = { 'sky-mor': 0.05, 'mnt-a': 0.18, 'noon-s0': 0.09, 'grass-a': 1.1, 'grass-s0': 0.3, ground: 0.5, 'hare-a': 0.2, 'hare-s0': 0.05, 'eagle-a': 0.15, 'eagle-s0': 0.02 }
const SUN_AZ = -50
/** Сурчина, на которой сидит заяц. */
const SEAT = { x: 2.35, z: -21.6 }
const groundAt = (x: number, z: number) => {
  const g = (a: number) => Math.exp(-a * a)
  return 0.3 * Math.sin(x * 0.06 + 0.4) * Math.cos(z * 0.05 + 1.1) + 0.12 * Math.sin(x * 0.13 - z * 0.09) + 0.04 * Math.sin(x * 0.47 + z * 0.33) + 0.34 * g((x - SEAT.x) / 1.5) * g((z - SEAT.z) / 1.3) + 3.4 * g((z + 150) / 46) * g((x + 46) / 60)
}
const GROUND = /* glsl */ `
float ga(float a){ return exp(-a*a); }
float ground(vec2 q){ float x = q.x, z = q.y;
  return .3*sin(x*.06+.4)*cos(z*.05+1.1) + .12*sin(x*.13-z*.09) + .04*sin(x*.47+z*.33) + .34*ga((x-${SEAT.x.toFixed(2)})/1.5)*ga((z+${(-SEAT.z).toFixed(2)})/1.3) + 3.4*ga((z+150.)/46.)*ga((x+46.)/60.); }`
/** Редкие облака гасят солнце пятнами, по траве скользит тень беркута. */
const SHADE = /* glsl */ `
uniform vec3 uBird;
float sunAt(vec3 p){
  float n = vn(p.xz*vec2(.012, .018) + vec2(-uTime*.02, uTime*.008) + 3.);
  float v = mix(.22, 1., smoothstep(.26, .46, n));
  vec2 d = (p.xz - uBird.xy - uSun.xz*p.y/uSun.y)*mat2(.8,.6,-.6,.8)/vec2(1.15, .5);
  return v*(1. - uBird.z*exp(-dot(d, d)*1.6));
}`
const KEYS = [
  [0.133, -0.4, 0.62, 9, -7, 2.4, 44],
  [0.15, 0, 0.66, 4, -6, 2.4, 44],
  [0.175, 0.5, 0.74, -9, -1, 1.7, 44],
  [0.193, 1.0, 0.62, -17.4, 5, 1.6, 44],
  [0.207, 1.1, 0.66, -18.6, 6, 2.2, 44],
  [0.23, 1.4, 1.1, -21.5, 6, 7.5, 46],
  [0.255, 1.8, 1.4, -26, 5, 10, 47],
  [0.29, 2.2, 1.5, -30, 6, 8, 47],
]
const CUTS = [-150, -80, -48, -34, -27, SEAT.z - 0.16, SEAT.z + 0.3, -17]
const PLAN: Plan = {
  ground: groundAt,
  belts: [
    [7, -30, 19, 0.03, 0.8],
    [-30, -52, 4.2, 0.15, 0.95],
    [-52, -95, 1.7, 0.5, 1],
    [-95, -180, 0.8, 0.85, 1.1],
    [-180, -290, 0.2, 1, 1.3],
  ],
  half: (z) => 3 + (9 - z) * 0.82,
  cuts: CUTS,
  near: 4,
  // перед зайцем травы меньше: его видно целиком
  bare: (x, z) => Math.hypot((x - SEAT.x) / 0.45, (z - SEAT.z - 0.35) / 0.4) < 1,
  trim: (x, z) => {
    // просвет от камеры к зайцу и дальше по его следу
    const near = z > SEAT.z - 0.3 ? Math.abs(x - SEAT.x + (z - SEAT.z) * 0.4) / (0.55 + (z - SEAT.z) * 0.06) : 9
    const away = z <= SEAT.z ? Math.abs(x - SEAT.x + (z - SEAT.z) * 0.62) / 0.9 : 9
    return Math.min(1, 0.42 + 0.58 * Math.max(0, Math.min(near, z > -30 ? away : 9) - 0.7) * 2)
  },
  stipa: 0.52,
  face: 0.34,
}
const STRIDE = 2.3
const SPEED = 9.5

/** Утро: степь, заяц на сурчине, беркут. Крыло закрывает кадр, под ним наступает день. */
export async function createMorning(camera: PerspectiveCamera, phone: boolean): Promise<Shot> {
  const pics = await loadPictures(FILES, phone)
  const kit = createReal({ ...pics, sky: pics['sky-mor'] }, { ground: GROUND, shade: SHADE })
  const bird = new Vector3(0, 0, 0)
  Object.assign(kit.shared, { uBird: { value: bird } })
  const scene = new Scene()
  const look = { ridge: 'mnt', shade: 'noon', row: { value: 0 }, turn: new Vector2(1, 0.24), dim: { value: new Vector3(0.62, 0.8, 0.12) } }
  scene.add(createVista(kit, look))
  const land = createLand(kit, groundAt, 1.7)
  land.renderOrder = -5
  scene.add(land)
  const meadow = await createMeadow(kit, phone ? 0.42 : 1, PLAN)
  scene.add(...meadow.layers)
  const mist = createMist(kit, -140, 7, 0.22)
  mist.renderOrder = 6
  scene.add(mist)
  const hare = createSprite(kit, { atlas: 'hare', cols: 4, rows: 6, w: 1.1, h: 0.62, gain: 2, upright: true, amb: 2, sun: 2.2, rim: 0.35 })
  const eagle = createSprite(kit, { atlas: 'eagle', cols: 6, rows: 5, w: 2.7, h: 2.7, gain: 2, amb: 1, sun: 1 })
  eagle.mesh.renderOrder = 95
  scene.add(hare.mesh, eagle.mesh)
  const rig = createRig(KEYS, { floor: groundAt })
  /** Бег идёт своим временем: остановил листание, заяц всё равно убежит. */
  let run = -1
  let shown = 1
  const a = new Vector3()
  const b = new Vector3()

  const moveHare = (p: number, time: number, dt: number) => {
    if (p < 0.195 && run > 0.6) {
      run = -1
      shown = 0
    }
    if (p > 0.2025 || (run >= 0 && p > 0.195)) run = Math.max(run + dt, (p - 0.2025) * 150, 0)
    else run = -1
    shown = Math.min(1, shown + dt * 2.5)
    const dash = Math.max(0, run)
    // первые мгновения прыжок набирает скорость, потом ровный бег с петлёй вправо
    const s = SPEED * (dash - 0.35 * (1 - Math.exp(-dash / 0.35)))
    const turn = Math.min(1, s / 26)
    const x = SEAT.x + s * lerp(0.62, 0.3, turn)
    const z = SEAT.z - s * lerp(0.7, 0.95, turn)
    const c = hare.cell
    if (run <= 0) {
      const chew = p < 0.183 ? 0.35 * (0.5 + 0.5 * Math.sin(time * 5.2)) * (Math.sin(time * 0.7) > -0.2 ? 1 : 0) : 0
      const k = p < 0.196 ? curve([0.18, 0.1845, 0.1885, 0.193], [0, 2, 4, 5], p) + chew : curve([0.196, 0.2025], [5, 7], p)
      const i = Math.min(6, Math.floor(k))
      c.set(i, i + 1, step(0.35, 0.65, k - i), shown)
      hare.blur.set(0, 0)
    } else {
      const k = ((s / STRIDE + 0.12) % 1) * 16
      const i = Math.floor(k)
      c.set(8 + i, 8 + ((i + 1) % 16), k - i, 1 - clamp01((s - 52) / 8))
      hare.blur.set(0.02 * clamp01(dash * 2), 0)
    }
    hare.at.set(x, groundAt(x, z) + 0.31 - 0.035, z)
    hare.mesh.renderOrder = CUTS.filter((q) => q < z).length * 10 + 5
    hare.mesh.visible = c.w > 0.01
  }

  const moveEagle = (p: number, time: number) => {
    // круг в вышине
    const h = time * 0.42
    const R = 13
    const far = a.set(33 + R * Math.sin(h - Math.PI / 2), 25 + Math.sin(time * 0.3) * 0.6, -88 - R * Math.cos(h - Math.PI / 2))
    // заход: точки в осях камеры, конец совпадает с крупной картинкой крыла
    const u = clamp01((p - 0.236) / (WING.from - 0.236))
    const [wx, wy, wz] = wingAt(0)
    const q = b.set(curve([0, 0.45, 0.8, 1], [-9, -9, -4.6, wx], u), curve([0, 0.45, 0.8, 1], [12, 4.6, 1.3, wy], u), -Math.exp(curve([0, 0.45, 0.8, 1], [Math.log(60), Math.log(24), Math.log(8.4), Math.log(wz)], u)))
    q.applyMatrix4(camera.matrixWorld)
    const k = step(0.232, 0.25, p)
    eagle.at.copy(far).lerp(q, k)
    const c = eagle.cell
    const seen = Math.atan2(eagle.at.x - camera.position.x, -(eagle.at.z - camera.position.z))
    if (k < 0.55) {
      const v = ((((h - seen) / (Math.PI * 2)) % 1) + 1) % 1
      const i = Math.floor(v * 16)
      c.set(i, (i + 1) % 16, v * 16 - i, 1)
    } else {
      const v = curve([0.3, 0.62, 1], [0, 3, 9], u)
      const i = Math.min(8, Math.floor(v))
      c.set(16 + i, 17 + i, v - i, 1)
    }
    // соседние ракурсы заметно разные: смешиваем только у самой границы
    c.z = step(0.3, 0.7, c.z)
    eagle.mesh.visible = p < WING.from
    // тень прошла по зайцу, и он сорвался
    const t = (p - 0.196) / 0.011
    bird.set(SEAT.x - 4.5 + 6 * t, SEAT.z + 3.4 - 4 * t, 0.85 * step(0, 0.15, t) * (1 - step(1.1, 1.5, t)))
  }

  scene.updateMatrixWorld(true)
  return {
    scene,
    aim(p, time, dt) {
      const tall = clamp01((1.25 - camera.aspect) / 0.7)
      rig(camera, p, time, (tilt, fov) => [tilt, fov + 14 * tall])
      if (tall) {
        // узкий экран: взгляд держит зайца, потом возвращается на общий путь
        const hold = tall * step(0.16, 0.18, p) * (1 - step(0.2, 0.225, p))
        const yaw = -Math.atan2(SEAT.x - camera.position.x, camera.position.z - SEAT.z) + 3 * RAD
        camera.rotation.y = lerp(camera.rotation.y, yaw, hold)
        camera.updateMatrixWorld(true)
      }
      const s = kit.shared
      const k = clamp01((p - 0.15) / 0.13)
      const el = lerp(11, 16, k) * RAD
      s.uTime.value = time
      s.uSun.value.set(Math.sin(SUN_AZ * RAD) * Math.cos(el), Math.sin(el), -Math.cos(SUN_AZ * RAD) * Math.cos(el))
      s.uLift.value = el - 7.3 * RAD
      s.uAmb.value.set(lerp(0.78, 0.95, k), lerp(0.86, 1.04, k), lerp(1.06, 1.24, k))
      s.uLight.value.set(lerp(6.4, 7.2, k), lerp(4.8, 5.9, k), lerp(3.1, 4.3, k))
      s.uMist.value = lerp(0.4, 0.2, k)
      meadow.cull(camera.position.z)
      meadow.touch(camera, dt)
      moveHare(p, time, dt)
      moveEagle(p, time)
      return { exposure: 0.62 }
    },
    setLevel: (n) => meadow.thin([1, 0.66, 0.4][n]!),
    dispose() {
      meadow.dispose()
      scene.children.forEach((o) => o instanceof Mesh && o.geometry.dispose())
      kit.dispose()
    },
  }
}
