import { MathUtils, type PerspectiveCamera } from 'three'
import { WATER } from './layout'
import { clamp01, CROSS, curve, step } from './progress'
import { groundAt } from './terrain'

/** Полёт камеры: p, x, высота над землёй или водой, z, поворот вправо, наклон вверх, угол обзора, крен. */
const MORNING: number[][] = [
  [0, 0, 1.05, 4, -2, 5.6, 40],
  [0.06, -0.5, 1.0, -4, -2.5, 5.6, 40],
  [0.12, -2, 1.0, -16, -5, 5, 42],
  [0.175, -4.4, 0.9, -80, -8, 3.4, 47],
  [0.194, -5, 1.05, -96, -10, 2.4, 47],
  [0.21, -5, 1.05, -101, -8, 3, 47],
  [0.2785, 0.5, 1.35, -147, -4, 4.2, 46],
]
/** Крыло беркута закрыло кадр: под ним камера переносится к поляне. */
const CUT = 0.2785
const DAY = [
  [0.2785, 7, 1.5, -165, 3, 3, 46],
  [0.33, 4, 1.55, -176, 12, 3, 44],
  [0.38, -1, 1.6, -183, 26, 3.2, 44],
  [0.42, -4, 1.6, -189, 30, 3.4, 45],
  [0.442, -5, 1.9, -214, 8, 2, 47],
  [0.461, -5, 2.8, -264, 4, 0, 47],
  [0.48, -3.5, 3, -298, 3, -1.5, 47],
  [0.53, 1, 2.3, -360, 4, 0.5, 46],
  [0.565, 3, 1.7, -396, 6, 1.5, 44],
  [0.605, 3, 1.5, -407, 8, 1, 44],
  [CROSS, 3, 0.14, -424, 8, -29, 46],
]
/** Узкий экран: камера не подходит к поляне вплотную и ведёт взгляд за юртой, пока та не готова. */
const DAY_TALL = [
  [0.2785, 7, 1.5, -165, 3, 3, 46],
  [0.33, 4, 1.55, -175, 10, 3, 44],
  [0.38, 0, 1.6, -180, 24, 3.2, 44],
  [0.42, -1.6, 1.6, -182, 31, 3.4, 45],
  [0.446, -5, 1.9, -214, 10, 2, 47],
  ...DAY.slice(5),
]
/** Та сторона воды. Мир перевёрнут и зеркален, поэтому крен начинается с 180. */
const NIGHT = [
  [CROSS, 3, 0.14, -424, 8, 29, 46, 180],
  [0.668, 3, 0.9, -429, 8, 25, 47, 165],
  [0.7, 4, 1.7, -436, 8, 14, 48, 12],
  [0.715, 5, 1.8, -438, 7, 14, 48, 0],
  [0.735, 5.5, 1.8, -440, 5, 19, 48, 0],
  [0.79, 7, 1.8, -445, 9, 20, 48, 0],
  [0.815, 9, 1.8, -449, 17, 12, 47, 0],
  [0.84, 12, 1.8, -456, 22, 1.5, 46, 0],
  [0.866, 17, 1.7, -465, 25, 0, 46, 0],
  [0.892, 23, 1.6, -472.7, 34, 0.5, 50, 0],
  [0.912, 26.3, 1.4, -478.2, 35.5, 4, 56, 0],
  [0.934, 27.3, 1.06, -479.65, 35.5, 11, 65, 0],
  [1, 27.34, 1.04, -479.72, 35.5, 12.5, 66, 0],
]
const [DAWN, NOON, NOON_TALL, DARK] = [MORNING, DAY, DAY_TALL, NIGHT].map((path) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => path.map((k) => k[i] ?? 0)))
const [X, H, Z, YAW, PITCH, FOV, ROLL] = [1, 2, 3, 4, 5, 6, 7] as const
const floorAt = (x: number, z: number) => Math.max(groundAt(x, z), WATER)

/** Берег, с которого человек ведёт солнце: всё озеро, лагерь и горы. */
export function shoreCamera(cam: PerspectiveCamera, time: number, sway: { x: number; y: number }) {
  const tall = cam.aspect < 1
  const [x, z, yaw, pitch] = [-6, -378, 5, tall ? 9 : 7.5]
  cam.position.set(x + sway.x * 0.2, Math.max(floorAt(x, z), WATER) + 3.4 + Math.sin(time * 0.4) * 0.03, z)
  cam.rotation.set(MathUtils.degToRad(pitch), MathUtils.degToRad(-yaw - Math.sin(time * 0.2) * 0.1), 0, 'YXZ')
  cam.fov = tall ? 62 : 46
  cam.updateProjectionMatrix()
  cam.updateMatrixWorld()
  look.x = x
  look.z = z
  look.dx = Math.sin(MathUtils.degToRad(yaw))
  look.dz = -Math.cos(MathUtils.degToRad(yaw))
}

export const look = { x: 0, z: 0, dx: 0, dz: -1 }

export function applyCamera(cam: PerspectiveCamera, p: number, time: number, sway: { x: number; y: number }) {
  const mirrored = p >= CROSS
  const tall = cam.aspect < 1
  const part = (p < CUT ? DAWN : mirrored ? DARK : tall ? NOON_TALL : NOON)!
  const at = (k: number) => curve(part[0]!, part[k]!, p)
  const x = at(X)
  const z = at(Z)
  // высота берётся по трём точкам впереди: камера не ныряет в холм
  const here = floorAt(x, z)
  const g = (here + floorAt(x, z - 3) + floorAt(x, z - 7)) / 3
  const y = Math.max(g, here) + at(H)
  const roll = MathUtils.degToRad(at(ROLL))
  // в зеркальном мире «вправо» на экране — это влево в долине
  const side = mirrored ? -Math.cos(roll) : 1
  // у самой воды камера не качается
  const rest = Math.min(1, Math.abs(p - CROSS) / 0.03)
  const yaw = at(YAW) + sway.x * side * 1.1 + Math.sin(time * 0.23) * 0.18
  let tilt = at(PITCH)
  // в низкую дверь юрты входят с поклоном: притолока уходит вверх из высокого кадра
  const bow = tall ? step(0.897, 0.912, p) * (1 - step(0.92, 0.938, p)) : 0
  if (tall) {
    // высокий кадр шире по вертикали: у воды смотрим круче, а над ценами поднимаем озеро выше текста
    tilt *= 1 + 0.3 * clamp01((Math.abs(tilt) - 10) / 19)
    tilt -= 8 * step(0.51, 0.545, p) * (1 - step(0.6, 0.63, p)) + 21 * step(0.915, 0.94, p)
    tilt -= 23 * bow
  }
  const pitch = tilt + sway.y * 0.6 + Math.sin(time * 0.31 + 1) * 0.12
  cam.position.set(x + sway.x * side * 0.25, y + Math.sin(time * 0.4) * 0.03 * rest, z)
  cam.rotation.set(MathUtils.degToRad(pitch), MathUtils.degToRad(-yaw), roll, 'YXZ')
  const fov = at(FOV) * (tall ? 1.42 - 0.22 * bow : 1)
  if (Math.abs(cam.fov - fov) > 0.001) {
    cam.fov = fov
    cam.updateProjectionMatrix()
  }
  const e = cam.projectionMatrix.elements
  if (e[0]! < 0 !== mirrored) {
    e[0] = -e[0]!
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
  }
  cam.updateMatrixWorld()
  const r = MathUtils.degToRad(yaw)
  look.x = x
  look.z = z
  look.dx = Math.sin(r)
  look.dz = -Math.cos(r)
}
