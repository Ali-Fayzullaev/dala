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
  [0.45, -5, 1.8, -214, 8, 2, 47],
  [0.475, -5, 2.4, -262, 4, 0, 47],
  [0.495, -3, 2.6, -300, 3, -1.5, 47],
  [0.53, 1, 2.3, -360, 4, 0.5, 46],
  [0.565, 3, 1.7, -396, 6, 1.5, 44],
  [0.605, 3, 1.5, -407, 8, 1, 44],
  [CROSS, 3, 0.14, -424, 8, -29, 46],
]
/** Та сторона воды. Мир перевёрнут и зеркален, поэтому крен начинается с 180. */
const NIGHT = [
  [CROSS, 3, 0.14, -424, 8, 29, 46, 180],
  [0.668, 3, 0.9, -429, 8, 25, 47, 165],
  [0.7, 4, 1.7, -436, 8, 14, 48, 12],
  [0.715, 5, 1.8, -438, 8, 12, 48, 0],
  [1, 5, 1.8, -439, 8, 12, 48, 0],
]
const PARTS = [MORNING, DAY, NIGHT].map((path) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => path.map((k) => k[i] ?? 0)))
const [X, H, Z, YAW, PITCH, FOV, ROLL] = [1, 2, 3, 4, 5, 6, 7] as const
const floorAt = (x: number, z: number) => Math.max(groundAt(x, z), WATER)

export const look = { x: 0, z: 0, dx: 0, dz: -1 }

export function applyCamera(cam: PerspectiveCamera, p: number, time: number, sway: { x: number; y: number }) {
  const mirrored = p >= CROSS
  const part = PARTS[p < CUT ? 0 : mirrored ? 2 : 1]!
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
  if (cam.aspect < 1) {
    // высокий кадр шире по вертикали: у воды смотрим круче, а над ценами поднимаем озеро выше текста
    tilt *= 1 + 0.3 * clamp01((Math.abs(tilt) - 10) / 19)
    tilt -= 8 * step(0.51, 0.545, p) * (1 - step(0.6, 0.63, p))
  }
  const pitch = tilt + sway.y * 0.6 + Math.sin(time * 0.31 + 1) * 0.12
  cam.position.set(x + sway.x * side * 0.25, y + Math.sin(time * 0.4) * 0.03 * rest, z)
  cam.rotation.set(MathUtils.degToRad(pitch), MathUtils.degToRad(-yaw), roll, 'YXZ')
  const fov = at(FOV) * (cam.aspect < 1 ? 1.42 : 1)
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
