import { BufferAttribute, BufferGeometry, Group, Mesh } from 'three'
import type { MaterialKit } from './kit'
import { BOAT, WATER, YURTS } from './layout'
import { groundAt } from './terrain'

type V = [number, number, number]

/** Набор плоских граней: у каждой своя нормаль и направление доски. */
export class Faces {
  pos: number[] = []
  nor: number[] = []
  /** x вдоль доски, y поперёк, z номер доски, w тон */
  uv: number[] = []
  quad(a: V, b: V, c: V, d: V, len: number, id: number, tone = 1) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]
    const n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!]
    const l = Math.hypot(...n) || 1
    const put = (p: V, x: number, y: number) => {
      this.pos.push(...p)
      this.nor.push(n[0]! / l, n[1]! / l, n[2]! / l)
      this.uv.push(x, y, id, tone)
    }
    put(a, 0, 0); put(b, len, 0); put(c, len, 1)
    put(a, 0, 0); put(c, len, 1); put(d, 0, 1)
  }
  /** Брус: середина, размеры, поворот вокруг вертикали. */
  box(c: V, s: V, turn: number, id: number, tone = 1) {
    const [cs, sn] = [Math.cos(turn), Math.sin(turn)]
    const at = (x: number, y: number, z: number): V => {
      const [px, pz] = [x * s[0] / 2, z * s[2] / 2]
      return [c[0] + cs * px + sn * pz, c[1] + (y * s[1]) / 2, c[2] - sn * px + cs * pz]
    }
    const long = s[0] >= s[2]
    const top = (y: 1 | -1) =>
      long ? this.quad(at(-1, y, y), at(1, y, y), at(1, y, -y), at(-1, y, -y), s[0], id, tone) : this.quad(at(y, y, 1), at(y, y, -1), at(-y, y, -1), at(-y, y, 1), s[2], id, tone)
    top(1)
    top(-1)
    for (const d of [1, -1] as const) {
      this.quad(at(-d, -1, d), at(d, -1, d), at(d, 1, d), at(-d, 1, d), s[0], id, tone)
      this.quad(at(d, -1, d), at(d, -1, -d), at(d, 1, -d), at(d, 1, d), s[2], id, tone)
    }
  }
  into() {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3))
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nor), 3))
    g.setAttribute('aWood', new BufferAttribute(new Float32Array(this.uv), 4))
    return g
  }
}

export const WOOD_VERT = /* glsl */ `uniform vec4 uBob; attribute vec4 aWood; varying vec3 vW, vN; varying vec4 vU;
void main(){
  vec3 p = position, n = normal;
  if(uBob.w > .5){
    /* лодка покачивается на привязи */
    float a = sin(uTime*.9)*.035, b = sin(uTime*.63 + 1.)*.018;
    vec3 c = p - uBob.xyz;
    c.xy = mat2(cos(a), sin(a), -sin(a), cos(a))*c.xy; n.xy = mat2(cos(a), sin(a), -sin(a), cos(a))*n.xy;
    c.y += b + c.z*sin(uTime*.7)*.012;
    p = c + uBob.xyz;
  }
  vW = p; vN = n; vU = aWood; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`
export const WOOD_FRAG = /* glsl */ `varying vec3 vW, vN; varying vec4 vU;
void main(){
  vec3 r = normalize(vW - cameraPosition), n = normalize(vN);
  n = dot(n, r) > 0. ? -n : n;
  float g = vn(vec2(vU.x*1.6 + vU.z*17., vU.y*9. + vU.z*5.))*.6 + vn(vec2(vU.x*7., vU.y*34. + vU.z))*.4;
  vec3 wood = mix(vec3(.17,.105,.062), vec3(.33,.225,.140), g)*(.72 + .5*h11(vU.z + 3.))*vU.w;
  /* щели между досками темнее */
  wood *= mix(.35, 1., smoothstep(.0, .09, min(vU.y, 1.-vU.y)));
  float mask = mix(.35, 1., sunMask(vW.xz));
  vec3 col = shade(wood, n, mask, vW);
  float back = pow(max(dot(r, uSun), 0.), 3.)*uDisc;
  col += uLight*mask*rimLight(n, r, 2.6)*(wood + .04)*(.2 + 2.*back);
  gl_FragColor = vec4(air(col, vW, 1.), 1.);
}`

/** Лодка длиной 3.9 м: нос по +z. */
function boat(f: Faces, at: V, turn: number) {
  const [cs, sn] = [Math.cos(turn), Math.sin(turn)]
  const N = 14
  const RIB = 8
  const place = (x: number, y: number, z: number): V => [at[0] + cs * x + sn * z, at[1] + y, at[2] - sn * x + cs * z]
  const hull = (i: number, k: number, inset: number): V => {
    const t = i / N
    const beam = 0.6 * Math.pow(Math.sin(Math.PI * Math.min(0.985, 0.2 + 0.8 * t)), 0.62)
    const a = (k / RIB) * 2 - 1
    const lift = 0.16 * Math.pow(Math.abs(t * 2 - 0.86), 2.6)
    const y = -0.2 + lift + (0.46 + lift * 0.55) * Math.pow(Math.abs(a), 2.2)
    return place(Math.sign(a) * Math.pow(Math.abs(a), 0.72) * Math.max(0.01, beam - inset), y + inset * (Math.abs(a) < 0.9 ? 1 : 0), (t - 0.5) * 3.9)
  }
  for (let i = 0; i < N; i++)
    for (let k = 0; k < RIB; k++) {
      f.quad(hull(i, k, 0), hull(i + 1, k, 0), hull(i + 1, k + 1, 0), hull(i, k + 1, 0), 0.28, k, 0.85)
      f.quad(hull(i, k, 0.045), hull(i + 1, k, 0.045), hull(i + 1, k + 1, 0.045), hull(i, k + 1, 0.045), 0.28, k + 20, 1.25)
    }
  // корма, скамьи и вёсла
  for (let k = 0; k < RIB / 2; k++) f.quad(hull(0, k, 0), hull(0, k + 1, 0), hull(0, RIB - k - 1, 0), hull(0, RIB - k, 0), 1, 40 + k)
  for (const z of [-1.05, 0.15]) f.box(place(0, 0.13, z), [1.02, 0.045, 0.28], turn, 50 + z, 1.5)
  for (const x of [-0.24, 0.2]) {
    f.box(place(x, 0.2, -0.2), [0.045, 0.045, 2.5], turn + x * 0.2, 60 + x, 1.7)
    f.box(place(x * 1.05, 0.2, 1.15), [0.15, 0.03, 0.55], turn + x * 0.2, 61 + x, 1.7)
  }
}

/** Терраса семейной юрты: настил на столбиках перед дверью. */
function terrace(f: Faces, y: (typeof YURTS)[number]) {
  const dir = [Math.sin(y.turn), Math.cos(y.turn)] as const
  const side = [Math.cos(y.turn), -Math.sin(y.turn)] as const
  const at = (u: number, v: number, h: number): V => [y.x + side[0] * u + dir[0] * v, h, y.z + side[1] * u + dir[1] * v]
  const top = groundAt(y.x, y.z) + 0.1
  for (let i = 0; i < 16; i++) f.box(at(0, 2.95 + i * 0.2, top), [5.2, 0.06, 0.185], y.turn, i, 1.25)
  for (const u of [-2.4, 0, 2.4]) for (const v of [3.2, 5.9]) f.box(at(u, v, top - 0.55), [0.16, 1.05, 0.16], y.turn, 30 + u + v)
  // низкий стол и две скамьи
  f.box(at(0.5, 4.5, top + 0.42), [1.5, 0.06, 0.7], y.turn, 70, 1.5)
  for (const u of [-0.1, 1.1]) f.box(at(u, 4.5, top + 0.22), [0.08, 0.38, 0.5], y.turn, 71)
  for (const v of [3.85, 5.15]) f.box(at(0.5, v, top + 0.24), [1.5, 0.06, 0.3], y.turn, 72 + v, 1.4)
  for (const v of [3.85, 5.15]) for (const u of [0, 1]) f.box(at(u, v, top + 0.12), [0.07, 0.2, 0.26], y.turn, 74 + v)
}

export function createProps(kit: MaterialKit) {
  const root = new Group()
  const add = (f: Faces, bob: V | null) => {
    const m = kit.make({ vertexShader: WOOD_VERT, fragmentShader: WOOD_FRAG, uniforms: { uBob: { value: [...(bob ?? [0, 0, 0]), bob ? 1 : 0] } } })
    const mesh = new Mesh(f.into(), m)
    mesh.frustumCulled = false
    root.add(mesh)
  }
  const b = new Faces()
  const at: V = [BOAT.x, WATER + 0.06, BOAT.z]
  boat(b, at, BOAT.turn)
  add(b, at)
  const t = new Faces()
  terrace(t, YURTS[6]!)
  add(t, null)
  return { root, dispose: () => root.children.forEach((o) => (o as Mesh).geometry.dispose()) }
}
