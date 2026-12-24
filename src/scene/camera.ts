import { MathUtils, type PerspectiveCamera } from 'three'
import { curve } from './progress'
import { groundAt } from './terrain'

/** Полёт камеры: p, x, высота над землёй, z, поворот вправо, наклон вверх, угол обзора. */
const MORNING: [number, number, number, number, number, number, number][] = [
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
const DAY: typeof MORNING = [
  [0.2785, 7, 1.5, -165, 3, 3, 46],
  [0.33, 4, 1.55, -176, 12, 3, 44],
  [0.38, -1, 1.6, -183, 26, 3.2, 44],
  [0.42, -4, 1.6, -189, 30, 3.4, 45],
  [0.45, -5, 1.8, -206, 8, 2, 47],
]
const PARTS = [MORNING, DAY].map((path) => [0, 1, 2, 3, 4, 5, 6].map((i) => path.map((k) => k[i]!)))
const [X, H, Z, YAW, PITCH, FOV] = [1, 2, 3, 4, 5, 6] as const

export const look = { x: 0, z: 0, dx: 0, dz: -1 }

export function applyCamera(cam: PerspectiveCamera, p: number, time: number, sway: { x: number; y: number }) {
  const part = PARTS[p < CUT ? 0 : 1]!
  const at = (k: number) => curve(part[0]!, part[k]!, p)
  const x = at(X)
  const z = at(Z)
  // высота берётся по трём точкам впереди: камера не ныряет в холм
  const here = groundAt(x, z)
  const g = (here + groundAt(x, z - 3) + groundAt(x, z - 7)) / 3
  const y = Math.max(g, here) + at(H)
  const yaw = at(YAW) + sway.x * 1.1 + Math.sin(time * 0.23) * 0.18
  const pitch = at(PITCH) + sway.y * 0.6 + Math.sin(time * 0.31 + 1) * 0.12
  cam.position.set(x + sway.x * 0.25, y + Math.sin(time * 0.4) * 0.03, z)
  cam.rotation.set(MathUtils.degToRad(pitch), MathUtils.degToRad(-yaw), 0, 'YXZ')
  const fov = at(FOV) * (cam.aspect < 1 ? 1.42 : 1)
  if (Math.abs(cam.fov - fov) > 0.001) {
    cam.fov = fov
    cam.updateProjectionMatrix()
  }
  cam.updateMatrixWorld()
  const r = MathUtils.degToRad(yaw)
  look.x = x
  look.z = z
  look.dx = Math.sin(r)
  look.dz = -Math.cos(r)
}
