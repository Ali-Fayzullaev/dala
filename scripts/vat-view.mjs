// Силуэты и свет кадров .vat без браузера: node scripts/vat-view.mjs файл.vat выход.png кадры [поворот в градусах]
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import sharp from 'sharp'
const [file, out, list, turn = '90'] = process.argv.slice(2)
const b = gunzipSync(readFileSync(file))
const hl = b.readUInt32LE(0)
const h = JSON.parse(b.subarray(4, 4 + hl))
let o = 4 + hl
const V = h.verts
const idx = new Uint16Array(b.buffer.slice(b.byteOffset + o, b.byteOffset + o + h.index * 2)); o += h.index * 2
const col = b.subarray(o, o + V * 4); o += V * 4
const n = h.frames * V * 3
const lowB = b.subarray(o, o + n), highB = b.subarray(o + n, o + 2 * n)
const pos = new Int32Array(n)
for (let f = 0; f < h.frames; f++) for (let i = 0; i < V * 3; i++) { const k = f * V * 3 + i; pos[k] = ((lowB[k] | (highB[k] << 8)) << 16 >> 16) + (f ? pos[k - V * 3] : 0) }
const W = 460, H = 380
const frames = list.split(',').map(Number)
const img = Buffer.alloc(W * frames.length * H * 3, 40)
const a = (Number(turn) * Math.PI) / 180
frames.forEach((f, c) => {
  const z = new Float32Array(W * H).fill(-1e9)
  const p = []
  for (let i = 0; i < V; i++) {
    const [x, y, zz] = [0, 1, 2].map((d) => h.lo[d] + (pos[f * V * 3 + d * V + i] / 4095) * h.span)
    p.push([x * Math.cos(a) + zz * Math.sin(a), y, -x * Math.sin(a) + zz * Math.cos(a)])
  }
  const s = 340 / h.span
  const mid = h.lo[1] + h.span * 0.42
  const P = p.map(([x, y, q]) => [W / 2 + x * s, H / 2 - (y - mid) * s, q])
  for (let t = 0; t < idx.length; t += 3) {
    const [i, j, k] = [idx[t], idx[t + 1], idx[t + 2]]
    const [A, B, C] = [P[i], P[j], P[k]]
    const u = p[j].map((v, d) => v - p[i][d]), w = p[k].map((v, d) => v - p[i][d])
    const N = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]
    const l = Math.hypot(...N) || 1
    const lit = 0.25 + 0.75 * Math.abs((N[0] * 0.4 + N[1] * 0.7 + N[2] * 0.6) / l)
    const D = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1])
    if (!D) continue
    for (let y = Math.max(0, Math.ceil(Math.min(A[1], B[1], C[1]))); y <= Math.min(H - 1, Math.max(A[1], B[1], C[1])); y++)
      for (let x = Math.max(0, Math.ceil(Math.min(A[0], B[0], C[0]))); x <= Math.min(W - 1, Math.max(A[0], B[0], C[0])); x++) {
        const e1 = ((x - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (y - A[1])) / D
        const e2 = ((B[0] - A[0]) * (y - A[1]) - (x - A[0]) * (B[1] - A[1])) / D
        if (e1 < 0 || e2 < 0 || e1 + e2 > 1) continue
        const q = A[2] + (B[2] - A[2]) * e1 + (C[2] - A[2]) * e2
        if (q < z[y * W + x]) continue
        z[y * W + x] = q
        for (let d = 0; d < 3; d++) img[(y * W * frames.length + c * W + x) * 3 + d] = Math.min(255, col[i * 4 + d] * lit * 1.6)
      }
  }
})
await sharp(img, { raw: { width: W * frames.length, height: H, channels: 3 } }).png().toFile(out)
