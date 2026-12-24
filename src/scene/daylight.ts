import { Color, Vector3, Vector4, type Texture } from 'three'
import { SUNRISE, SUNSET } from './layout'
import { CROSS, curve, lerp, step } from './progress'

type Key = {
  t: number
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
  /** Кучевые облака и их тени на земле */
  cloud: number
}

/** Единственная таблица времени суток. Всё в сцене берёт цвет отсюда. */
const KEYS: Key[] = [
  { t: 0, top: '#2B3A5C', mid: '#94708C', low: '#F6AE7E', light: '#FFC08A', power: 1.15, amb: '#566CA8', ambPower: 0.78, glow: 1, haze: 1, mist: 1, mistH: 1, lit: 0.12, cloud: 0 },
  { t: 0.06, top: '#34558A', mid: '#B9868F', low: '#FABB86', light: '#FFC68E', power: 1.45, amb: '#5F78B2', ambPower: 0.78, glow: 0.92, haze: 0.92, mist: 0.9, mistH: 1, lit: 0.5, cloud: 0.25 },
  { t: 0.12, top: '#2A619F', mid: '#8FA8CB', low: '#F6C48E', light: '#FFD096', power: 1.5, amb: '#5F82BC', ambPower: 0.74, glow: 0.36, haze: 0.62, mist: 0.5, mistH: 0.8, lit: 0.84, cloud: 0.8 },
  { t: 0.2, top: '#2F76B4', mid: '#7DB3DA', low: '#F0DDB6', light: '#FFE6BA', power: 1.62, amb: '#6A93C8', ambPower: 0.72, glow: 0.24, haze: 0.56, mist: 0.34, mistH: 0.6, lit: 1, cloud: 1 },
  { t: 0.28, top: '#3A82BE', mid: '#86BADB', low: '#E3E4D0', light: '#FFF0D2', power: 1.72, amb: '#739CCF', ambPower: 0.74, glow: 0.16, haze: 0.52, mist: 0.22, mistH: 0.55, lit: 1, cloud: 1 },
  { t: 0.37, top: '#3F88C4', mid: '#8FC1DD', low: '#DCE8E6', light: '#FFF7E4', power: 1.8, amb: '#7BA3D2', ambPower: 0.78, glow: 0.1, haze: 0.5, mist: 0.16, mistH: 0.5, lit: 1, cloud: 0.9 },
  { t: 0.46, top: '#3873B2', mid: '#9FB4CB', low: '#F9CF92', light: '#FFD596', power: 1.7, amb: '#6E88B8', ambPower: 0.74, glow: 0.3, haze: 0.62, mist: 0.2, mistH: 0.55, lit: 1, cloud: 0.9 },
  { t: 0.53, top: '#3A4F8C', mid: '#C98A86', low: '#FFA25A', light: '#FFAE66', power: 1.6, amb: '#6A6CA2', ambPower: 0.7, glow: 0.7, haze: 0.8, mist: 0.34, mistH: 0.6, lit: 1, cloud: 0.85 },
  { t: 0.6, top: '#3B2F56', mid: '#B4526A', low: '#FF7A3D', light: '#FF8A48', power: 1.45, amb: '#5C5488', ambPower: 0.66, glow: 0.82, haze: 0.95, mist: 0.46, mistH: 0.7, lit: 0.9, cloud: 0.8 },
  { t: 0.645, top: '#241F44', mid: '#7A3F66', low: '#E0623C', light: '#FF7440', power: 0.7, amb: '#4A4676', ambPower: 0.56, glow: 0.9, haze: 0.95, mist: 0.5, mistH: 0.7, lit: 0.5, cloud: 0.6 },
  { t: 0.675, top: '#0E1534', mid: '#2F3260', low: '#5E4566', light: '#9DB7E8', power: 0, amb: '#35446F', ambPower: 0.5, glow: 0, haze: 0.8, mist: 0.4, mistH: 0.6, lit: 0.8, cloud: 0.2 },
  { t: 0.72, top: '#050A1B', mid: '#0D1833', low: '#1D2F54', light: '#9DB7E8', power: 0.3, amb: '#33497A', ambPower: 0.42, glow: 0.1, haze: 0.62, mist: 0.4, mistH: 0.6, lit: 1, cloud: 0 },
  { t: 1, top: '#060B1C', mid: '#0E1A36', low: '#1B2B4D', light: '#9DB7E8', power: 0.3, amb: '#33497A', ambPower: 0.42, glow: 0.1, haze: 0.62, mist: 0.4, mistH: 0.6, lit: 1, cloud: 0 },
]
const COLORS = ['top', 'mid', 'low', 'light', 'amb'] as const
const NUMBERS = ['power', 'ambPower', 'glow', 'haze', 'mist', 'mistH', 'lit', 'cloud'] as const
const keys = KEYS.map((k) => ({ ...k, ...(Object.fromEntries(COLORS.map((c) => [c, new Color(k[c])])) as Record<(typeof COLORS)[number], Color>) }))

/** Солнце идёт по дуге слева направо: восход, полдень над головой, закат. */
const SUN_T = [0, 0.06, 0.12, 0.2, 0.28, 0.37, 0.46, 0.53, 0.6, 0.645, 0.68]
const SUN_EL = [3.4, 6, 11, 27, 40, 52, 30, 12, 4.4, 1.6, -5]
const SUN_AZ = [SUNRISE, SUNRISE - 1, SUNRISE - 6, -38, -52, 4, 52, 28, SUNSET + 1, SUNSET, SUNSET - 1]
const RAD = Math.PI / 180

export type Shared = ReturnType<typeof createShared>

/** Общие uniform-объекты: одни и те же ссылки получает каждый материал. */
export function createShared(ground: Texture) {
  return {
    uTime: { value: 0 },
    /** Направление на светило: днём солнце, ночью луна за кадром */
    uSun: { value: new Vector3(0, 0.1, -1) },
    /** Виден ли солнечный диск */
    uDisc: { value: 1 },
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
    uCloud: { value: 0 },
    /** 0 день, 1 глубокая ночь: звёзды, окна, костры */
    uNight: { value: 0 },
    uPtr: { value: new Vector4(0, 0, 0, 0) },
    /** Костёр: место и сила */
    uFire: { value: new Vector4(0, -100, 0, 0) },
    uGround: { value: ground },
    /** Размер звезды: в отражении половинного разрешения пиксель крупнее */
    uPx: { value: 1 },
  }
}

const sunDir = new Vector3()
export function sunAt(t: number, out = sunDir) {
  const el = curve(SUN_T, SUN_EL, t) * RAD
  const az = curve(SUN_T, SUN_AZ, t) * RAD
  return out.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el))
}
const MOON = new Vector3(-0.62, 0.62, -0.32).normalize()

export function applyDaylight(s: Shared, t: number, sun?: Vector3) {
  let i = 0
  while (i < keys.length - 2 && t > keys[i + 1]!.t) i++
  const a = keys[i]!
  const b = keys[i + 1]!
  const k = Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t)))
  const f = Object.fromEntries(NUMBERS.map((n) => [n, lerp(a[n], b[n], k)])) as Record<(typeof NUMBERS)[number], number>
  s.uTop.value.lerpColors(a.top, b.top, k)
  s.uMid.value.lerpColors(a.mid, b.mid, k)
  s.uLow.value.lerpColors(a.low, b.low, k)
  s.uLight.value.lerpColors(a.light, b.light, k).multiplyScalar(f.power)
  s.uAmb.value.lerpColors(a.amb, b.amb, k).multiplyScalar(f.ambPower * 1.5)
  s.uGlow.value = f.glow
  s.uHaze.value = f.haze
  s.uMist.value = f.mist
  s.uMistH.value = f.mistH
  s.uLit.value = f.lit
  s.uCloud.value = f.cloud
  s.uNight.value = step(0.64, 0.715, t)
  // смена солнца на луну происходит, когда прямого света нет совсем
  if (t < 0.675) s.uSun.value.copy(sun ?? sunAt(t))
  else s.uSun.value.copy(MOON)
  s.uDisc.value = t < 0.675 ? 1 : 0
}

/**
 * Два времени для зеркала. До перехода над водой закат, а в отражении уже ночь.
 * После перехода они меняются местами, поэтому склейки нет.
 */
export function clocks(p: number) {
  const dusk = p < 0.6 ? p : lerp(0.6, 0.72, step(0.65, 0.76, p))
  const night = p < 0.585 ? p : Math.max(p, lerp(0.585, 0.72, step(0.585, 0.636, p)))
  return p < CROSS ? { above: dusk, below: night } : { above: night, below: dusk }
}
