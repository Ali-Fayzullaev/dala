// Точки созвездия с поверхности модели: node scripts/tiger.mjs [превью.png]
// Выход public/models/tiger.bin: на точку четыре u16: x, y, z (доли габарита) и яркость. Полосы тигра остаются пустыми.
import { readFileSync, writeFileSync } from 'node:fs'
import sharp from 'sharp'

const COUNT = 9000
const b = readFileSync('assets-src/models/tiger.glb')
const jl = b.readUInt32LE(12)
const j = JSON.parse(b.subarray(20, 20 + jl))
const bin = b.subarray(20 + jl + 8)
const view = (a) => {
  const v = j.bufferViews[a.bufferView]
  return (v.byteOffset ?? 0) + (a.byteOffset ?? 0)
}
const prim = j.meshes[0].primitives[0]
const floats = (k, n) => {
  const a = j.accessors[k]
  const stride = j.bufferViews[a.bufferView].byteStride ?? n * 4
  const o = view(a)
  return Array.from({ length: a.count }, (_, i) => Array.from({ length: n }, (_, c) => bin.readFloatLE(o + i * stride + c * 4)))
}
const pos = floats(prim.attributes.POSITION, 3)
const uv = floats(prim.attributes.TEXCOORD_0, 2)
const ia = j.accessors[prim.indices]
const ix = Array.from({ length: ia.count }, (_, i) => bin.readUInt16LE(view(ia) + i * 2))
const iv = j.bufferViews[j.images[0].bufferView]
const { data, info } = await sharp(bin.subarray(iv.byteOffset ?? 0, (iv.byteOffset ?? 0) + iv.byteLength)).removeAlpha().raw().toBuffer({ resolveWithObject: true })
const colour = (u, v) => {
  const x = Math.min(info.width - 1, Math.max(0, Math.floor(u * info.width)))
  const y = Math.min(info.height - 1, Math.max(0, Math.floor(v * info.height)))
  const o = (y * info.width + x) * info.channels
  return (data[o] * 0.45 + data[o + 1] * 0.4 + data[o + 2] * 0.15) / 255
}
let s = 7
const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
const sub = (a, c) => a.map((v, i) => v - c[i])
const tris = []
let area = 0
for (let i = 0; i < ix.length; i += 3) {
  const [a, c, d] = [pos[ix[i]], pos[ix[i + 1]], pos[ix[i + 2]]]
  const [u, v] = [sub(c, a), sub(d, a)]
  area += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])
  tris.push([area, i])
}
const lo = [0, 1, 2].map((k) => Math.min(...pos.map((p) => p[k])))
const hi = [0, 1, 2].map((k) => Math.max(...pos.map((p) => p[k])))
const out = new Uint16Array(COUNT * 4)
let n = 0
// полосы: на боках поперёк тела и к животу тоньше, на ногах и хвосте кольцами
const wob = (v) => Math.sin(v * 7.1) * 0.6 + Math.sin(v * 17.3 + 2) * 0.4
function stripe(x, y, z) {
  if (z < 0.125) return y < 0.62 && Math.sin(y * 52 + z * 40) > 0.15
  if (z > 0.86) return Math.sin(z * 95 - y * 30) > 0.62 && y > 0.8
  if (y < 0.44) return y > 0.12 && Math.sin(y * 58 + z * 12) > 0.42
  const side = z * 58 + wob(y * 1.3 + z * 2) * 1.7 + (y - 0.7) * (z > 0.6 ? 9 : -7) + (x > 0.5 ? 1.3 : 0)
  const thick = 0.02 + 0.8 * Math.abs(y - 0.62) * (y > 0.62 ? -0.6 : 2.6)
  return Math.sin(side) > Math.min(0.85, thick)
}
// точки не ближе шага друг к другу: россыпь ровная, без комков
const cell = 1.65
const used = new Map()
for (let guard = 0; n < COUNT && guard < 4e5; guard++) {
  const r = rnd() * area
  const [, i] = tris.find((t) => t[0] >= r)
  let [e, f] = [rnd(), rnd()]
  if (e + f > 1) [e, f] = [1 - e, 1 - f]
  const mix = (q) => q[ix[i]].map((v, k) => v * (1 - e - f) + q[ix[i + 1]][k] * e + q[ix[i + 2]][k] * f)
  const p = mix(pos)
  const l = colour(...mix(uv))
  if (l < 0.2 && rnd() > 0.05) continue
  if (stripe(...p.map((v, c) => (v - lo[c]) / (hi[c] - lo[c]))) && rnd() > 0.012) continue
  const near = cell * (guard > 1.5e5 ? 0.55 : 1)
  const key = p.map((v) => Math.floor(v / cell))
  let ok = true
  for (let a = -1; a <= 1 && ok; a++) for (let c = -1; c <= 1 && ok; c++) for (let d = -1; d <= 1 && ok; d++) for (const q of used.get(`${key[0] + a},${key[1] + c},${key[2] + d}`) ?? []) if (Math.hypot(...sub(q, p)) < near) ok = false
  if (!ok) continue
  const k = key.join()
  used.set(k, [...(used.get(k) ?? []), p])
  p.forEach((v, c) => (out[n * 4 + c] = Math.round(((v - lo[c]) / (hi[c] - lo[c])) * 65535)))
  out[n * 4 + 3] = Math.round(Math.min(1, l) * 65535)
  n++
}
writeFileSync('public/models/tiger.bin', Buffer.from(out.buffer, 0, n * 8))
console.log(`точек ${n}, габариты ${hi.map((v, k) => (v - lo[k]).toFixed(1)).join(' x ')}, картинка ${info.width}x${info.height}`)
if (process.argv[2]) {
  const W = 1400
  const H = 760
  const px = Buffer.alloc(W * H)
  for (let i = 0; i < n; i++) {
    if (out[i * 4] < 30000) continue
    const x = 40 + (out[i * 4 + 2] / 65535) * 1300
    const y = 720 - (out[i * 4 + 1] / 65535) * 690
    for (let a = 0; a < 3; a++) for (let c = 0; c < 3; c++) px[(Math.round(y) + a) * W + Math.round(x) + c] = 90 + (out[i * 4 + 3] / 65535) * 160
  }
  await sharp(px, { raw: { width: W, height: H, channels: 1 } }).png().toFile(process.argv[2])
}
