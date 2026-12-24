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
export const sunEl = (p: number) => curve([0, 0.025, 0.06, 0.15], [4.62, 5.35, 6.4, 8.4], p)
/** Где сейчас граница света на лугу, метры по z. */
export const front = (p: number) => curve([0, 0.012, 0.035, 0.062], [-175, -120, -30, 40], p)

/** Свет дня: рассеянный от неба и прямой от солнца, в единицах HDRI. */
export function lightAt(p: number) {
  const k = clamp01(p / 0.15)
  const mix = (a: readonly number[], b: readonly number[]) => a.map((v, i) => lerp(v, b[i]!, k)) as [number, number, number]
  return {
    amb: mix([0.5, 0.52, 0.62], [0.64, 0.66, 0.74]),
    sun: mix([4.4, 2.2, 0.92], [5.6, 3.7, 2.1]),
    /** Выдержка: снимаем против света, поэтому земля остаётся в тени. */
    exposure: lerp(0.52, 0.42, k),
    mist: lerp(0.8, 0.45, k),
  }
}

/** Камера: медленный шаг вперёд на уровне груди. */
export function cameraAt(p: number, time: number) {
  const z = curve([0, 0.04, 0.08, 0.12, 0.16], [4, -3, -11, -19.5, -27], p)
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

const f = (v: number) => v.toFixed(3)
/** Прямое солнце рассвета: тени букв и юрт, граница света, полосы от далёкого гребня. */
export const SHADE = /* glsl */ `
/* прямое солнце: тень букв и юрт ложится по лучу, край мягче с расстоянием */
float sunAt(vec3 p){
  float v = 1.;
  float t = (${f(LETTERS.z)} - p.z)/uSun.z;
  if(t > 0.){
    vec3 h = p + uSun*t; vec2 uv = vec2((h.x - ${f(LETTERS.x0)})/${f(LETTERS.x1 - LETTERS.x0)}, (${f(LETTERS.y1)} - h.y + .8)/${f(LETTERS.y1 - LETTERS.y0)});
    if(uv.x > 0. && uv.x < 1. && uv.y > 0.) v *= 1. - textureLod(uShade, min(uv, .97), log2(1. + t*.16)).a;
  }
${YURTS.map(
  (y) => /* glsl */ `  { float t = (${f(y.z)} - p.z)/uSun.z; if(t > 0.){ vec3 h = p + uSun*t; vec2 q = vec2((h.x - ${f(y.x)})/${f(YURT_BOX.half * 0.86)}, max(h.y - .5, 0.)/2.6); float s = .05 + t*.004; v *= smoothstep(1. - s, 1. + s, length(q*vec2(1., 1.) + vec2(0., q.x*q.x*.35))); } }`,
).join('\n')}
  /* неровности далёкого гребня: свет ложится широкими полосами */
  float band = vn(vec2(p.x*.031 - p.z*.007 + 3., p.z*.011));
  /* солнце встаёт, и граница тени хребта бежит по лугу к зрителю */
  float edge = p.z + (vn(vec2(p.x*.06, 3.)) + vn(vec2(p.x*.19, 8.))*.5 - .7)*22. - max(p.y, 0.)*3.;
  v *= 1. - smoothstep(uFront - 9., uFront + 13., edge);
  return v*mix(.35, 1., smoothstep(.22, .55, band));
}`
