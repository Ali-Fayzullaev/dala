/**
 * Шанырак снизу, радиус обода 1. Одна геометрия на два места:
 * тонкая линия загрузки (SVG) и силуэт, сквозь который пролетает камера (шейдер).
 */
export const RAYS = 48
export const RADIUS = 0.27
/** Дуги кульдиреуша: сдвиг от середины. Две тройки крест-накрест. */
const BARS = [-0.3, 0, 0.3] as const
const bow = (o: number, u: number) => o * (1.42 - 0.82 * u * u)

const pt = (x: number, y: number) => `${(x * 100).toFixed(2)} ${(y * 100).toFixed(2)}`
/** Линии в порядке рисования: обод, внутренний обод, дуги, уыки по кругу. */
export function strokes() {
  const out: { d: string; len: number }[] = []
  const ring = (r: number, k: number) => {
    const n = 72
    out.push({ d: 'M' + Array.from({ length: n + 1 }, (_, i) => pt(r * Math.sin((i / n) * 2 * Math.PI * k), -r * Math.cos((i / n) * 2 * Math.PI * k))).join('L'), len: 2 * Math.PI * r })
  }
  ring(1.06, 1)
  ring(0.94, -1)
  for (const turn of [0, 1])
    for (const o of BARS) {
      const e = Math.sqrt(1 - (o * 0.86) ** 2) * 0.94
      const p = Array.from({ length: 25 }, (_, i) => {
        const u = -e + (2 * e * i) / 24
        const v = bow(o, u)
        // крест повёрнут на 45 градусов
        const [x, y] = turn ? [v, u] : [u, v]
        return pt((x - y) * Math.SQRT1_2, (x + y) * Math.SQRT1_2)
      })
      out.push({ d: 'M' + p.join('L'), len: 2 * e })
    }
  for (let i = 0; i < RAYS; i++) {
    const a = ((i + 0.5) / RAYS) * 2 * Math.PI
    out.push({ d: `M${pt(1.06 * Math.sin(a), -1.06 * Math.cos(a))}L${pt(1.62 * Math.sin(a), -1.62 * Math.cos(a))}`, len: 0.56 })
  }
  return out
}

/** Расстояние до дерева шанырака. q в радиусах обода, w — половина толщины бруса. */
export const SHANYRAK = /* glsl */ `
float shBar(vec2 q, float w){
  float d = 9.;
  vec2 r = vec2(q.x + q.y, q.y - q.x)*.70710678;
  for(int i=-1;i<=1;i++){ float o = float(i)*.3;
    d = min(d, abs(r.y - o*(1.42 - .82*r.x*r.x)) - w);
    d = min(d, abs(r.x - o*(1.42 - .82*r.y*r.y)) - w); }
  return d;
}
float shRay(vec2 q, float w){
  float a = atan(q.x, q.y)/6.2831853*${RAYS.toFixed(1)}; float f = (fract(a) - .5)*6.2831853/${RAYS.toFixed(1)};
  return abs(sin(f))*length(q) - w;
}`
