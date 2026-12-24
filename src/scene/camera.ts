import { MathUtils, type PerspectiveCamera } from 'three'
import { DAY_KEYS, curve } from './daylight'
import { groundAt } from './terrain'
import type { Variant, VariantId } from './variants'

type Track = { x: number[]; h: number[]; z: number[]; yaw: number[]; pitch: number[]; fov: number[] }

/** Полёт камеры. h — высота над землёй, углы в градусах, yaw плюс вправо. Ключи те же, что у времени суток. */
const TRACKS: Record<VariantId, Track> = {
  1: {
    x: [4, 3, 0, -6, -2],
    h: [3.4, 3.1, 2.2, 1.15, 1.7],
    z: [4, -8, -30, -88, -150],
    yaw: [2, 2.5, 5, 10, 4],
    pitch: [3.2, 3.4, 2.6, 1.5, 2.4],
    fov: [42, 42, 43, 48, 46],
  },
  2: {
    x: [0, 0, 0, 5, 0],
    h: [4.2, 3.8, 2.8, 1.35, 2.1],
    z: [6, -6, -30, -90, -150],
    yaw: [0, 0, 1, 7, 2],
    pitch: [4, 4.2, 3.4, 2.4, 3],
    fov: [42, 42, 43, 48, 46],
  },
  3: {
    x: [0, -1, -4, -8, 0],
    h: [1.05, 1.0, 0.95, 0.85, 1.3],
    z: [4, -8, -32, -92, -152],
    yaw: [-2, -2.5, -6, -12, -4],
    pitch: [5.6, 5.8, 5, 3.6, 4.4],
    fov: [40, 40, 42, 48, 46],
  },
}

export const look = { x: 0, z: 0, dx: 0, dz: -1 }

export function applyCamera(cam: PerspectiveCamera, v: Variant, p: number, time: number, sway: { x: number; y: number }) {
  const t = TRACKS[v.id]
  const at = (k: keyof Track) => curve(DAY_KEYS, t[k], p)
  const x = at('x')
  const z = at('z')
  // высота берётся по трём точкам впереди: камера не ныряет в холм
  const g = (groundAt(x, z, v.terrain) + groundAt(x, z - 3, v.terrain) + groundAt(x, z - 7, v.terrain)) / 3
  const y = Math.max(g, groundAt(x, z, v.terrain)) + at('h')
  const portrait = cam.aspect < 1
  const yaw = at('yaw') + sway.x * 1.1 + Math.sin(time * 0.23) * 0.18
  const pitch = at('pitch') + sway.y * 0.6 + Math.sin(time * 0.31 + 1) * 0.12
  cam.position.set(x + sway.x * 0.25, y + Math.sin(time * 0.4) * 0.03, z)
  cam.rotation.set(MathUtils.degToRad(pitch), MathUtils.degToRad(-yaw), 0, 'YXZ')
  const fov = at('fov') * (portrait ? 1.42 : 1)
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
