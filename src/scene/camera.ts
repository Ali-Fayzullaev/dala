import { MathUtils, type PerspectiveCamera } from 'three'
import { curve } from './progress'
import { groundAt } from './terrain'

/** Полёт камеры: p, x, высота над землёй, z, поворот вправо, наклон вверх, угол обзора. */
const PATH: [number, number, number, number, number, number, number][] = [
  [0, 0, 1.05, 4, -2, 5.6, 40],
  [0.06, -1, 1.0, -8, -2.5, 5.8, 40],
  [0.12, -4, 0.95, -32, -6, 5, 42],
  [0.2, -8, 0.85, -92, -12, 3.6, 48],
  [0.28, 0, 1.3, -150, -4, 4.4, 46],
]
const col = (i: number) => PATH.map((k) => k[i]!)
const [P, X, H, Z, YAW, PITCH, FOV] = [0, 1, 2, 3, 4, 5, 6].map(col) as [number[], number[], number[], number[], number[], number[], number[]]

export const look = { x: 0, z: 0, dx: 0, dz: -1 }

export function applyCamera(cam: PerspectiveCamera, p: number, time: number, sway: { x: number; y: number }) {
  const at = (k: number[]) => curve(P, k, p)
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
