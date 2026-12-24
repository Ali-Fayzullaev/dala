import { ClampToEdgeWrapping, DataTexture, DataUtils, HalfFloatType, LinearFilter, RGBAFormat } from 'three'
import { CAMP, FIRE, GLADE, HOME, LAKE, MOUND, RIDGE, SHOAL, WATER, YURTS } from './layout'
import { pace } from './pace'
import { lerp, step } from './progress'

const gauss = (d: number) => Math.exp(-d)

/** Высота земли без поляны и озера. */
function wild(x: number, z: number) {
  const roll =
    Math.sin(x * 0.019 + 1.3) * Math.cos(z * 0.016 + 0.4) +
    0.55 * Math.sin(x * 0.037 - z * 0.029 + 0.5) +
    0.25 * Math.sin(x * 0.083 + z * 0.061)
  // кочки и ложбины: их видно в скользящем свете
  const hummock = Math.sin(x * 0.21 + Math.sin(z * 0.13) * 1.4) * Math.sin(z * 0.17 + x * 0.06) * 0.2 + Math.sin(x * 0.43 - z * 0.31) * 0.06
  const m = x - 24 * Math.sin(z * 0.012 + 0.6)
  const side = step(34, 260, Math.abs(m)) * (9 + 5 * Math.sin(z * 0.021 + x * 0.013) + 2.4 * Math.sin(x * 0.051 + z * 0.037))
  // пологие холмы по обе стороны тропы
  const hills = step(9, 46, Math.abs(m)) * (2.7 * Math.sin(x * 0.047 + z * 0.031 + 1.1) * Math.cos(z * 0.043 - x * 0.012) + 1.5 * Math.sin(x * 0.09 - z * 0.071 + 2))
  const start = 3.2 * gauss(((z - 2) * (z - 2)) / 1900)
  const crest = 5 * gauss(((z + 290) * (z + 290)) / 2600) * (0.78 + 0.22 * Math.sin(x * 0.021 + 2))
  const herd = 2.3 * gauss(((x - RIDGE.x) * (x - RIDGE.x)) / 1500 + ((z - RIDGE.z) * (z - RIDGE.z)) / 120)
  // площадка рассветных юрт чуть выше травы
  const knoll = 2.7 * gauss(((x - 24) ** 2) / 190 + ((z + 47) ** 2) / 110)
  const mound = 0.5 * gauss(((x - MOUND.x) ** 2 + (z - MOUND.z) ** 2) / 3.2)
  return 0.9 * roll + hummock * step(0, 30, Math.abs(z)) + side + hills * step(20, 60, -z) * (1 - step(430, 560, -z)) + start + crest + herd + knoll + mound - 8 * step(300, 430, -z)
}

/** Высота земли в точке. Единственный источник рельефа: в шейдеры она попадает текстурой. */
export function groundAt(x: number, z: number) {
  let h = wild(x, z)
  const g = gauss(((x - GLADE.x) ** 2 + (z - GLADE.z) ** 2) / 480)
  h = lerp(h, wild(GLADE.x, GLADE.z), Math.min(1, g * 1.5))
  const shore = Math.sin(x * 0.043 + 1) * 0.1 + Math.sin(x * 0.11 + z * 0.05) * 0.05 + Math.sin(x * 0.29 - z * 0.2) * 0.018
  const d = ((x - LAKE.x) / LAKE.rx) ** 2 + ((z - LAKE.z) / LAKE.rz) ** 2 + shore
  // берега выше воды, где бы ни прошёл рельеф
  const bank = WATER + 0.9 + 0.5 * Math.sin(x * 0.05 + 2) * Math.sin(z * 0.04)
  h = h > bank + 1.5 ? h : bank + 0.75 * Math.exp((h - bank - 1.5) / 0.75) + 0.75
  h = lerp(h, WATER - 2.4, 1 - step(0.62, 1.16, d))
  // коса выходит в озеро от правого берега
  const along = step(-9, 8, x - CAMP.x + 14)
  const c = Math.exp(-(((z - CAMP.z + 4) / (13 + 10 * along)) ** 2)) * along
  // отмель для табуна и островок отдельной юрты
  const shoal = Math.exp(-(((z - SHOAL.z + Math.sin(x * 0.07) * 1.2) / 5) ** 4)) * (1 - step(70, 110, Math.abs(x - SHOAL.x)))
  h = Math.max(h, lerp(WATER - 2.4, WATER - SHOAL.depth, shoal))
  const own = YURTS[7]!
  const islet = Math.exp(-((Math.hypot((x - own.x) * 0.86, z - own.z) / 5.4) ** 4))
  h = Math.max(h, lerp(WATER - 2.4, WATER + 0.62, islet))
  return Math.max(h, lerp(WATER - 2.4, WATER + 1.15 + 0.12 * Math.sin(x * 0.3) * Math.sin(z * 0.27), Math.min(1, c * 1.35)))
}

/** Вытоптано: круг у костра и тропа от него к двери юрты. */
function trodden(x: number, z: number) {
  const [dx, dz] = [HOME.x + Math.sin(HOME.turn) * 3.6 - FIRE.x, HOME.z + Math.cos(HOME.turn) * 3.6 - FIRE.z]
  const [px, pz] = [x - FIRE.x, z - FIRE.z]
  const t = Math.min(1, Math.max(0, (px * dx + pz * dz) / (dx * dx + dz * dz)))
  const edge = 0.5 * Math.sin(x * 1.3 + z * 0.7) + 0.3 * Math.sin(z * 2.1 - x)
  return Math.min(step(2.5, 4, Math.hypot(px, pz) + edge), step(0.4, 1.6, Math.hypot(px - dx * t, pz - dz * t) + edge * 0.4))
}

/** Камыш у косы: кусты по самой кромке воды. */
function reeds(x: number, z: number, h: number) {
  const band = step(-0.5, -0.15, h - WATER) * (1 - step(0.2, 0.5, h - WATER))
  const near = 1 - step(24, 34, Math.hypot(x - CAMP.x + 6, z - CAMP.z))
  return band * near * step(0.1, 0.55, Math.sin(x * 0.55 + 0.9) * Math.sin(z * 0.62 - x * 0.2 + 1.2) + 0.25 * Math.sin(x * 1.7))
}

/** Где растёт трава: 1 густо, 0 голая земля, песок или вода. */
function meadowAt(x: number, z: number, h: number) {
  const wet = step(0.2, 0.62, h - WATER)
  const glade = step(4.6, 9.5, Math.hypot(x - GLADE.x, z - GLADE.z))
  const ridge = 1 - 0.2 * gauss(((x - RIDGE.x) ** 2) / 900 + ((z - RIDGE.z) ** 2) / 30)
  const mound = step(0.6, 2.1, Math.hypot(x - MOUND.x, z - MOUND.z))
  let near = 1
  for (const y of YURTS) near = Math.min(near, step(2.9, 5.2, Math.hypot(x - y.x, z - y.z)))
  return Math.max(reeds(x, z, h), wet * lerp(0.12, 1, glade) * trodden(x, z) * ridge * mound * near)
}

/** Область запечённой земли: x0, z0, ширина, глубина. */
export const FIELD = { x: -420, z: -700, w: 840, d: 800 }

/** Земля текстурой: высота, наклоны и трава. Любой рельеф стоит шейдеру одну выборку. */
export async function bakeGround(size = 800) {
  const n = size
  const h = new Float32Array(n * n)
  const at = (i: number, k: number) => [FIELD.x + ((i + 0.5) / n) * FIELD.w, FIELD.z + ((k + 0.5) / n) * FIELD.d] as const
  for (let k = 0; k < n; k++) {
    if (k % 8 === 0) await pace()
    for (let i = 0; i < n; i++) h[k * n + i] = groundAt(...at(i, k))
  }
  const data = new Uint16Array(n * n * 4)
  const dx = (FIELD.w / n) * 2
  const dz = (FIELD.d / n) * 2
  for (let k = 0; k < n; k++) {
    if (k % 8 === 0) await pace()
    for (let i = 0; i < n; i++) {
      const o = (k * n + i) * 4
      const v = h[k * n + i]!
      const [x, z] = at(i, k)
      data[o] = DataUtils.toHalfFloat(v)
      data[o + 1] = DataUtils.toHalfFloat((h[k * n + Math.min(n - 1, i + 1)]! - h[k * n + Math.max(0, i - 1)]!) / dx)
      data[o + 2] = DataUtils.toHalfFloat((h[Math.min(n - 1, k + 1) * n + i]! - h[Math.max(0, k - 1) * n + i]!) / dz)
      data[o + 3] = DataUtils.toHalfFloat(meadowAt(x, z, v))
    }
  }
  const t = new DataTexture(data, n, n, RGBAFormat, HalfFloatType)
  t.minFilter = t.magFilter = LinearFilter
  t.wrapS = t.wrapT = ClampToEdgeWrapping
  t.needsUpdate = true
  return t
}
