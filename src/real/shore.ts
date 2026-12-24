/** Костёр на берегу. */
export const FIRE = { x: 18.2, z: -473.8 }
/** Юрта, в которую входит камера, и куда смотрит её дверь: радианы, 0 к зрителю. */
export const HOME = { x: 29, z: -482, turn: -0.62 }

/** Тропа от берега к двери и отворот к костру: точки x, z. */
export const TRAIL = [[19.4, -468], [21.4, -472.2], [24.1, -475.6], [27.2, -479.6]] as const
export const TURNOFF = [[21.2, -471.8], [19.4, -473.4]] as const
/** Кошма у огня: середина, поворот. */
export const FELT = { x: 20.35, z: -475.5, turn: 0.5 }
/** Спящая лошадь. */
export const DOZE = { x: 20.6, z: -479.4 }
const seg = (x: number, z: number, a: readonly [number, number], b: readonly [number, number]) => {
  const [u, v] = [b[0] - a[0], b[1] - a[1]]
  const t = Math.min(1, Math.max(0, ((x - a[0]) * u + (z - a[1]) * v) / (u * u + v * v)))
  return Math.hypot(x - a[0] - u * t, z - a[1] - v * t)
}
/** Сколько метров до тропы. */
export const trailAt = (x: number, z: number) => Math.min(seg(x, z, TRAIL[0], TRAIL[1]), seg(x, z, TRAIL[1], TRAIL[2]), seg(x, z, TRAIL[2], TRAIL[3]), seg(x, z, TURNOFF[0], TURNOFF[1]))
const v2 = (p: readonly [number, number]) => `vec2(${p[0].toFixed(2)}, ${p[1].toFixed(2)})`
export const TRAIL_GLSL = /* glsl */ `
float seg(vec2 p, vec2 a, vec2 b){ vec2 u = b - a; return distance(p, a + u*clamp(dot(p - a, u)/dot(u, u), 0., 1.)); }
float trail(vec2 p){ return min(min(seg(p, ${v2(TRAIL[0])}, ${v2(TRAIL[1])}), seg(p, ${v2(TRAIL[1])}, ${v2(TRAIL[2])})), min(seg(p, ${v2(TRAIL[2])}, ${v2(TRAIL[3])}), seg(p, ${v2(TURNOFF[0])}, ${v2(TURNOFF[1])}))); }`

/** Озеро лежит на высоте 0. Низкая коса с лагерем за водой и камыш у ног зрителя. */
export const SPIT = { x: 34, z: -487 }
const g = (a: number) => Math.exp(-a * a)
const sm = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
/** Линия берега косы: на глубине z при данном x. */
const edge = (x: number) => -469.4 - 1.6 * Math.sin(x * 0.13 + 0.8) - 0.7 * Math.sin(x * 0.37) - 13 * g((x - 6) / 7) - 60 * sm(2, -9, x)
export const shoreAt = (x: number, z: number) => {
  const inside = edge(x) - z
  const spit = -0.5 + 0.5 * sm(-1.6, 0.2, inside) + 0.55 * sm(0, 9, inside) + 0.05 * Math.sin(x * 0.9 + z * 0.7)
  const near = -0.6 + 0.62 * sm(-407.2, -404.8, z + 1.1 * Math.sin(x * 0.21)) + 1.1 * sm(-405, -388, z)
  return Math.max(spit, near)
}
export const SHORE = /* glsl */ `
float ga(float a){ return exp(-a*a); }
float sm_(float a, float b, float x){ float t = clamp((x - a)/(b - a), 0., 1.); return t*t*(3. - 2.*t); }
float ground(vec2 q){ float x = q.x, z = q.y;
  float e = -469.4 - 1.6*sin(x*.13 + .8) - .7*sin(x*.37) - 13.*ga((x - 6.)/7.) - 60.*sm_(2., -9., x), i = e - z;
  float s = -.5 + .5*sm_(-1.6, .2, i) + .55*sm_(0., 9., i) + .05*sin(x*.9 + z*.7);
  float n = -.6 + .62*sm_(-407.2, -404.8, z + 1.1*sin(x*.21)) + 1.1*sm_(-405., -388., z);
  return max(s, n); }`
/** Юрты лагеря: на двоих у воды, семейная, отдельная. Порядок как в списке цен. */
export const CAMP_YURTS = [
  { x: HOME.x, z: HOME.z, s: 1.08, k: 0 },
  { x: 43, z: -491, s: 1.12, k: 1 },
  { x: 14.5, z: -492, s: 0.98, k: 1 },
] as const

