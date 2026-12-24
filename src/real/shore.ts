/** Костёр на берегу. */
export const FIRE = { x: 18.2, z: -473.8 }
/** Юрта, в которую входит камера, и куда смотрит её дверь: радианы, 0 к зрителю. */
export const HOME = { x: 29, z: -482, turn: -0.62 }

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

