import { DataTexture, DynamicDrawUsage, FloatType, InstancedBufferAttribute, InstancedBufferGeometry, BufferAttribute, Mesh, NearestFilter, RGBAFormat, Vector2 } from 'three'
import type { MaterialKit } from './kit'

export type Clip = { at: number; n: number; sec: number; speed?: number }
type Head = { verts: number; index: number; frames: number; lo: [number, number, number]; span: number; clips: Record<string, Clip> }
export type Vat = Awaited<ReturnType<typeof loadVat>>

const WIDTH = 2048

/** Кадры вершин из scripts/blender/animals.py: формат описан там же. */
export async function loadVat(url: string) {
  const res = await fetch(url)
  if (!res.ok || !res.body) throw new Error(`Не загрузилось: ${url}`)
  const buf = await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  const len = new DataView(buf).getUint32(0, true)
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len))) as Head
  let o = 4 + len
  const index = new Uint16Array(buf.slice(o, o + head.index * 2))
  o += head.index * 2
  const V = head.verts
  const paint = new Uint8Array(buf.slice(o, o + V * 4))
  o += V * 4
  const n = head.frames * V
  const lowByte = new Uint8Array(buf, o, n * 3)
  const highByte = new Uint8Array(buf, o + n * 3, n * 3)
  const normal = new Int8Array(buf, o + n * 6, n * 2)
  const rows = Math.ceil(V / WIDTH)
  const data = new Float32Array(WIDTH * rows * head.frames * 4)
  const at = new Int32Array(V * 3)
  const dir = new Int32Array(V * 2)
  for (let f = 0; f < head.frames; f++)
    for (let i = 0; i < V; i++) {
      const k = (f * rows * WIDTH + i) * 4
      for (let d = 0; d < 3; d++) {
        const s = f * V * 3 + d * V + i
        const j = d * V + i
        at[j] = at[j]! + (((lowByte[s]! | (highByte[s]! << 8)) << 16) >> 16)
        data[k + d] = head.lo[d]! + (at[j]! / 4095) * head.span
      }
      for (let d = 0; d < 2; d++) {
        const j = d * V + i
        // разности нормалей записаны одним байтом с переполнением
        dir[j] = ((dir[j]! + normal[f * V * 2 + d * V + i]!) << 24) >> 24
      }
      data[k + 3] = (dir[i]! + 128) * 256 + dir[V + i]! + 128
    }
  const tex = new DataTexture(data, WIDTH, rows * head.frames, RGBAFormat, FloatType)
  tex.minFilter = tex.magFilter = NearestFilter
  tex.needsUpdate = true
  const rest = new Float32Array(V * 3)
  for (let i = 0; i < V; i++) rest.set(data.subarray(i * 4, i * 4 + 3), i * 3)
  return { index, paint, rest, tex, rows, clips: head.clips }
}

const VERT = /* glsl */ `
uniform highp sampler2D uVat; uniform vec2 uRows;
attribute vec4 aPaint, iPos, iA, iB, iC, iTint; /* место и поворот | кадры a | кадры b и масштаб | наклон, крен, случай, тень */
varying vec3 vW, vN, vL; varying vec4 vP, vT; varying float vSeed;
vec4 tap(float f){ int i = gl_VertexID; return texelFetch(uVat, ivec2(i % ${WIDTH}, int(f)*int(uRows.x) + i / ${WIDTH}), 0); }
vec3 dec(float w){ float a = floor(w/256.); vec2 e = (vec2(a, w - a*256.) - 128.)/127.;
  vec3 n = vec3(e, 1. - abs(e.x) - abs(e.y)); if(n.z < 0.) n.xy = (1. - abs(n.yx))*vec2(n.x >= 0. ? 1. : -1., n.y >= 0. ? 1. : -1.); return n; }
void pose(vec3 k, out vec3 p, out vec3 n){
  vec4 a = tap(k.x), b = tap(k.y); p = mix(a.xyz, b.xyz, k.z); n = mix(dec(a.w), dec(b.w), k.z);
}
void main(){
  vec3 p, n; pose(iA.xyz, p, n);
  if(iA.w > .001){ vec3 q, m; pose(iB.xyz, q, m); p = mix(p, q, iA.w); n = mix(n, m, iA.w); }
  float s = iB.w, cp = cos(iC.x), sp = sin(iC.x), cr = cos(iC.y), sr = sin(iC.y), cy = cos(iPos.w), sy = sin(iPos.w);
  mat3 R = mat3(cy,0.,-sy, 0.,1.,0., sy,0.,cy) * mat3(1.,0.,0., 0.,cp,-sp, 0.,sp,cp) * mat3(cr,sr,0., -sr,cr,0., 0.,0.,1.);
  vW = R*p*s + iPos.xyz; vN = R*normalize(n);
  vL = position; vP = aPaint; vT = iTint; vSeed = iC.z;
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
}`

const FRAG = /* glsl */ `
varying vec3 vW, vN, vL; varying vec4 vP, vT; varying float vSeed;
void main(){
  vec3 r = vW - cameraPosition; float d = length(r); r /= d;
  vec3 n = normalize(vN);
#ifndef FEATHERS
  if(dot(n, r) > .25) n = -n;
#endif
  vec3 alb = pow(vP.rgb, vec3(2.2));
  float hair = smoothstep(.75, 1., vP.a), hard = smoothstep(.25, .5, vP.a)*(1.-hair);
#ifdef HORSE
  /* масть: оттенок берётся у каждой лошади свой, светотень рисунка остаётся */
  float l = dot(alb, vec3(.3,.59,.11))/.196;
  float leg = smoothstep(.62, .30, vL.y);
  vec3 coat = vT.rgb*clamp(l, .3, 1.35);
  coat = mix(coat, coat*.30, leg*(1.-vT.w)*.8);
  vec3 mane = mix(vec3(.030,.022,.022), vec3(.56,.46,.32), vT.w);
  alb = mix(mix(coat, mane, hair), alb, hard);
#endif
  /* шерсть намёком: короткие штрихи вдоль тела, грива прядями */
#ifdef FEATHERS
  /* кроющие перья черепицей: стержень, бородки, светлая кайма */
  float ax = abs(vL.x), size = mix(1., .62, smoothstep(.45, .8, ax));
  vec2 q = vec2(ax*21.*size + vL.z*3., (vL.z + .6)*8.5*size); q.x += .5*mod(floor(q.y), 2.);
  vec2 c = fract(q) - vec2(.5, 0.);
  float tip = c.y + c.x*c.x*2.2, wide = abs(c.x);
  float barb = vn(vec2((c.y - wide*.9)*24., floor(q.x)*7. + c.x*5.));
  float fur = .35 + .45*barb - .30*smoothstep(.30, .5, wide) + .25*(1.-smoothstep(.0, .035, wide));
  fur += .35*smoothstep(.22, .06, abs(tip - .16)) - .30*smoothstep(.12, .0, c.y);
  alb *= .68 + .66*fur;
#else
  float fur = vn(vec2(vL.y*26. + vL.x*9., vL.z*9. - vL.y*4.) + vSeed*9.)*.6 + vn(vec2(vL.y*70., vL.z*22.))*.4;
  if(hair > .5) fur = vn(vec2(vL.z*42. + vL.y*9., vL.y*4.));
  alb *= .80 + .40*fur;
#endif
  n = normalize(n + (fur - .5)*.34*vec3(.3,1.,.3));
  float mask = mix(.35, 1., sunMask(vW.xz));
  /* брюхо закрыто от неба собственным телом */
  float under = mix(1., .55, smoothstep(.1, -.9, n.y));
  vec3 col = shade(alb*under, n, mask, vW);
  /* контровой край: солнце за спиной зверя зажигает контур */
  float back = pow(max(dot(normalize(r*vec3(1.,.5,1.)), uSun), 0.), 3.)*uDisc;
  float fres = rimLight(n, r, 2.4);
  col += uLight*mask*fres*(alb*1.6 + .10)*(.18 + 3.0*back)*(.6 + .8*fur)*mix(1., 1.5, hair);
  col += uAmb*fres*.10;
  col = mix(col, col*mix(.30, 1., smoothstep(.0, .42, vL.y)), vT.a < -.5 ? 1. : 0.);
  gl_FragColor = vec4(air(col, vW, 1.), 1.);
}`

/** Поза одного зверя на этот кадр. */
export type Pose = {
  x: number
  y: number
  z: number
  yaw: number
  pitch?: number
  roll?: number
  scale?: number
  a: Clip
  pa: number
  b?: Clip
  pb?: number
  /** 0 только a, 1 только b */
  mix?: number
  seed?: number
}

export function createAnimal(kit: MaterialKit, vat: Vat, max: number, kind: 'HORSE' | 'FUR' | 'FEATHERS', tints?: readonly (readonly [number, number, number, number])[]) {
  const g = new InstancedBufferGeometry()
  g.setAttribute('position', new BufferAttribute(vat.rest, 3))
  g.setAttribute('aPaint', new BufferAttribute(vat.paint, 4, true))
  g.setIndex(new BufferAttribute(vat.index, 1))
  const make = () => {
    const a = new InstancedBufferAttribute(new Float32Array(max * 4), 4)
    a.setUsage(DynamicDrawUsage)
    return a
  }
  const [iPos, iA, iB, iC, iTint] = [make(), make(), make(), make(), make()]
  for (let i = 0; i < max; i++) iTint.setXYZW(i, ...((tints?.[i % tints.length] ?? [1, 1, 1, 0]) as [number, number, number, number]))
  Object.entries({ iPos, iA, iB, iC, iTint }).forEach(([k, a]) => g.setAttribute(k, a))
  g.instanceCount = 0
  const m = kit.make({ vertexShader: VERT, fragmentShader: FRAG, defines: { [kind]: 1 }, uniforms: { uVat: { value: vat.tex }, uRows: { value: new Vector2(vat.rows, 0) } } })
  const mesh = new Mesh(g, m)
  mesh.frustumCulled = false
  const frame = (c: Clip, phase: number) => {
    const f = (phase - Math.floor(phase)) * c.n
    const i = Math.floor(f) % c.n
    return [c.at + i, c.at + ((i + 1) % c.n), f - Math.floor(f)] as const
  }
  let n = 0
  return {
    mesh,
    clips: vat.clips,
    begin: () => void (n = 0),
    push(p: Pose) {
      if (n >= max) return
      iPos.setXYZW(n, p.x, p.y, p.z, p.yaw)
      const a = frame(p.a, p.pa)
      const b = frame(p.b ?? p.a, p.pb ?? p.pa)
      iA.setXYZW(n, ...a, p.b ? (p.mix ?? 0) : 0)
      iB.setXYZW(n, ...b, p.scale ?? 1)
      iC.setXYZW(n, p.pitch ?? 0, p.roll ?? 0, p.seed ?? n * 0.37, 0)
      n++
    },
    end() {
      g.instanceCount = n
      mesh.visible = n > 0
      if (n) for (const a of [iPos, iA, iB, iC]) a.needsUpdate = true
    },
    dispose() {
      g.dispose()
      vat.tex.dispose()
    },
  }
}
export type Animal = ReturnType<typeof createAnimal>
