import { clamp01, curve, lerp } from '@/scene/progress'

/** Живой кусок: от 0 до FADE[0], дальше растворение в прежнем дне. */
export const FADE = [0.14, 0.158] as const
export const LETTERS = { z: -160, x0: -10, x1: 78, y0: -1.5, y1: 31.5 }
export const YURTS = [
  { x: 20, z: -53 },
  { x: 30, z: -62 },
] as const
/** Поле карточки юрты вокруг её середины, метры. */
export const YURT_BOX = { half: 3.9, y0: -0.35, y1: 3.85 }
export const HERD_Z = -50
export const SUN_AZ = -13
const RAD = Math.PI / 180

/** Рельеф луга. Та же формула в GLSL ниже. */
export function groundAt(x: number, z: number) {
  const g = (a: number) => Math.exp(-a * a)
  return (
    0.34 * Math.sin(x * 0.05 + 1.3) * Math.cos(z * 0.043 + 0.4) +
    0.16 * Math.sin(x * 0.11 - z * 0.087) +
    0.05 * Math.sin(x * 0.43 + Math.sin(z * 0.31)) * Math.sin(z * 0.37 + x * 0.13) +
    1.25 * g((z + 51) / 15) * g((x + 24) / 34) +
    4.2 * g((z + 163) / 30) * g((x - 34) / 72) -
    0.5 * g((z + 26) / 13)
  )
}
export const GROUND = /* glsl */ `
float ga(float a){ return exp(-a*a); }
float ground(vec2 q){ float x = q.x, z = q.y;
  return .34*sin(x*.05+1.3)*cos(z*.043+.4) + .16*sin(x*.11-z*.087) + .05*sin(x*.43+sin(z*.31))*sin(z*.37+x*.13)
    + 1.25*ga((z+51.)/15.)*ga((x+24.)/34.) + 4.2*ga((z+163.)/30.)*ga((x-34.)/72.) - .5*ga((z+26.)/13.); }`

/** Высота солнца: в начале оно выходит из-за гребня. */
export const sunEl = (p: number) => curve([0, 0.03, 0.07, 0.15], [4.75, 5.5, 6.7, 9.2], p)

/** Свет дня: рассеянный от неба и прямой от солнца, в единицах HDRI. */
export function lightAt(p: number) {
  const k = clamp01(p / 0.15)
  const mix = (a: readonly number[], b: readonly number[]) => a.map((v, i) => lerp(v, b[i]!, k)) as [number, number, number]
  return {
    amb: mix([0.5, 0.52, 0.62], [0.64, 0.66, 0.74]),
    sun: mix([4.2, 2.15, 0.92], [6.2, 4.1, 2.3]),
    /** Выдержка: снимаем против света, поэтому земля остаётся в тени. */
    exposure: lerp(0.5, 0.46, k),
    mist: lerp(0.8, 0.45, k),
  }
}

/** Камера: медленный шаг вперёд на уровне груди. */
export function cameraAt(p: number, time: number) {
  const z = curve([0, 0.04, 0.08, 0.12, 0.16], [4, -0.5, -5.2, -10, -14.5], p)
  const x = curve([0, 0.08, 0.16], [0, -0.25, -0.7], p)
  // рука оператора: дрожь очень слабая и неровная
  const hand = (a: number, b: number) => Math.sin(time * a) * 0.6 + Math.sin(time * b + 1.7) * 0.4
  return {
    x: x + hand(0.31, 0.83) * 0.012,
    y: groundAt(x, z) * 0.5 + 0.35 + curve([0, 0.16], [1.12, 1.2], p) + hand(0.43, 1.01) * 0.008,
    z,
    yaw: (2 + curve([0, 0.16], [0, 1], p) + hand(0.27, 0.71) * 0.1) * RAD,
    pitch: (curve([0, 0.16], [5.2, 5.6], p) + hand(0.37, 0.91) * 0.08) * RAD,
  }
}
export const sunDir = (p: number): [number, number, number] => {
  const e = sunEl(p) * RAD
  const a = SUN_AZ * RAD
  return [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)]
}
