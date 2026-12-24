import { Color, Vector3, Vector4 } from 'three'
import { step } from './progress'
import type { Variant } from './variants'

type Key = {
  p: number
  top: string
  mid: string
  low: string
  light: string
  /** Сила прямого света */
  power: number
  /** Рассеянный свет: им же красится тень */
  amb: string
  ambPower: number
  glow: number
  haze: number
  mist: number
  mistH: number
  /** Сколько земли уже достали лучи, 0..1 */
  lit: number
}

/** Единственная таблица времени суток. Всё в сцене берёт цвет отсюда. */
const KEYS: Key[] = [
  { p: 0, top: '#2B3A5C', mid: '#94708C', low: '#F6AE7E', light: '#FFC08A', power: 1.15, amb: '#566CA8', ambPower: 0.78, glow: 1, haze: 1, mist: 1, mistH: 1, lit: 0.12 },
  { p: 0.06, top: '#37507A', mid: '#BE8D92', low: '#FABB86', light: '#FFC68E', power: 1.55, amb: '#667DB0', ambPower: 0.8, glow: 1.12, haze: 0.95, mist: 0.92, mistH: 1, lit: 0.5 },
  { p: 0.12, top: '#4B76A2', mid: '#BDB4BA', low: '#FBD3A0', light: '#FFD7A6', power: 1.75, amb: '#7690BC', ambPower: 0.84, glow: 0.95, haze: 0.85, mist: 0.72, mistH: 0.85, lit: 0.82 },
  { p: 0.2, top: '#5F97BF', mid: '#A9C8D6', low: '#F3E6C8', light: '#FFECC6', power: 1.9, amb: '#80A3CB', ambPower: 0.88, glow: 0.6, haze: 0.7, mist: 0.42, mistH: 0.7, lit: 1 },
  { p: 0.28, top: '#5A97C3', mid: '#9FC6DA', low: '#E9EAD9', light: '#FFF4DA', power: 2, amb: '#86ABD2', ambPower: 0.9, glow: 0.4, haze: 0.6, mist: 0.28, mistH: 0.6, lit: 1 },
]

const keys = KEYS.map((k) => ({
  ...k,
  top: new Color(k.top),
  mid: new Color(k.mid),
  low: new Color(k.low),
  light: new Color(k.light),
  amb: new Color(k.amb),
}))

export type Shared = ReturnType<typeof createShared>

/** Общие uniform-объекты: одни и те же ссылки получает каждый материал. */
export function createShared(v: Variant) {
  const t = v.terrain
  return {
    uTime: { value: 0 },
    uSun: { value: new Vector3(0, 0.1, -1) },
    uTop: { value: new Color() },
    uMid: { value: new Color() },
    uLow: { value: new Color() },
    uLight: { value: new Color() },
    uAmb: { value: new Color() },
    uGlow: { value: 1 },
    uHaze: { value: 1 },
    uMist: { value: 1 },
    uMistH: { value: 1 },
    uLit: { value: 0 },
    uPtr: { value: new Vector4(0, 0, 0, 0) },
    uTer: { value: [t.roll, t.side, t.start, t.crest, t.drop] },
  }
}

const RAD = Math.PI / 180

/** Плавная кривая через точки: без изломов скорости на ключах. */
export function curve(xs: readonly number[], ys: readonly number[], x: number) {
  const n = xs.length
  if (x <= xs[0]!) return ys[0]!
  if (x >= xs[n - 1]!) return ys[n - 1]!
  let i = 0
  while (x > xs[i + 1]!) i++
  const slope = (k: number) => {
    if (k === 0) return (ys[1]! - ys[0]!) / (xs[1]! - xs[0]!)
    if (k === n - 1) return (ys[n - 1]! - ys[n - 2]!) / (xs[n - 1]! - xs[n - 2]!)
    return (ys[k + 1]! - ys[k - 1]!) / (xs[k + 1]! - xs[k - 1]!)
  }
  const h = xs[i + 1]! - xs[i]!
  const t = (x - xs[i]!) / h
  const t2 = t * t
  const t3 = t2 * t
  return (
    (2 * t3 - 3 * t2 + 1) * ys[i]! +
    (t3 - 2 * t2 + t) * h * slope(i) +
    (-2 * t3 + 3 * t2) * ys[i + 1]! +
    (t3 - t2) * h * slope(i + 1)
  )
}

export const DAY_KEYS = KEYS.map((k) => k.p)

export function applyDaylight(s: Shared, v: Variant, p: number) {
  let i = 0
  while (i < keys.length - 2 && p > keys[i + 1]!.p) i++
  const a = keys[i]!
  const b = keys[i + 1]!
  const t = step(a.p, b.p, p) * 0.5 + Math.min(1, Math.max(0, (p - a.p) / (b.p - a.p))) * 0.5
  const f = (k: 'power' | 'ambPower' | 'glow' | 'haze' | 'mist' | 'mistH' | 'lit') => a[k] + (b[k] - a[k]) * t
  s.uTop.value.lerpColors(a.top, b.top, t)
  s.uMid.value.lerpColors(a.mid, b.mid, t)
  s.uLow.value.lerpColors(a.low, b.low, t)
  // в ковыле камера смотрит против солнца, поэтому к утру свет мягче
  const soft = v.id === 3 ? 1 - 0.42 * step(0.0, 0.12, p) : 1
  s.uLight.value.lerpColors(a.light, b.light, t).multiplyScalar(f('power') * soft)
  s.uAmb.value.lerpColors(a.amb, b.amb, t).multiplyScalar(f('ambPower') * 1.5)
  s.uGlow.value = f('glow') * (v.id === 3 ? 1 - 0.5 * step(0.01, 0.13, p) : 1)
  s.uHaze.value = f('haze')
  s.uMist.value = f('mist')
  s.uMistH.value = f('mistH')
  s.uLit.value = f('lit')
  const el = curve(DAY_KEYS, v.sun, p) * RAD
  // солнце поднимается и уходит в сторону: утром долина получает боковой свет
  const az = (v.azimuth + (v.azimuth >= 0 ? 1 : -1) * 34 * step(0.08, 0.28, p)) * RAD
  s.uSun.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el))
}
