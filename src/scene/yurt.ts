import { BufferAttribute, BufferGeometry, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Vector4, type PerspectiveCamera } from 'three'
import type { MaterialKit } from './kit'
import { GLADE, HOME, YURTS } from './layout'
import { createOrnament } from './ornament'
import { chosen, clamp01, step } from './progress'
import { groundAt } from './terrain'

/** Размеры в метрах: радиус, высота решётки, круг шанырака. */
export const R = 2.9
export const WALL = 1.62
export const RING = { r: 0.66, h: 3.02 }
const TAU = Math.PI * 2
const DOOR = 0.17

/** Общие формулы юрты: по ним строятся и войлок, и уыки. */
export const YURT_GLSL = /* glsl */ `
/* профиль крыши: t 0 у решётки, 1 у шанырака */
vec2 roof(float t){ float k = 1.-t; return k*k*vec2(${R}, ${WALL}) + 2.*t*k*vec2(2.42, 2.42) + t*t*vec2(${RING.r}, ${RING.h}); }
mat2 turn(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
`

class Sheet {
  pos: number[] = []
  aux: number[] = []
  index: number[] = []
  /** Сетка nu × nv: f возвращает [x, y, z, a, b, c, d]. */
  grid(nu: number, nv: number, f: (u: number, v: number) => number[]) {
    const base = this.pos.length / 3
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const k = f(i / nu, j / nv)
        this.pos.push(k[0]!, k[1]!, k[2]!)
        this.aux.push(k[3]!, k[4]!, k[5]!, k[6]!)
      }
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const a = base + j * (nu + 1) + i
        this.index.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1)
      }
  }
  into<T extends BufferGeometry>(g: T, name: string) {
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3))
    g.setAttribute(name, new BufferAttribute(new Float32Array(this.aux), 4))
    g.setIndex(new BufferAttribute(new Uint32Array(this.index), 1))
    return g
  }
}

/* ---------- войлок и дверь ---------- */
// aK.x: 0 стена, 1 крыша, 2 дверь, 3 круг шанырака
const SHELL_VERT = /* glsl */ `${YURT_GLSL}
attribute vec4 aK, iPos, iEx; /* масштаб, стена, крыша, свет внутри */ uniform float uOpen;
varying vec3 vW, vN; varying vec4 vK; varying float vGlow;
void main(){
  vec3 p = position, n = vec3(0.,1.,0.);
  float k = aK.x, th = aK.y;
  if(k < .5){
    float lim = mix(${DOOR}, ${(TAU - DOOR).toFixed(4)}, iEx.y);
    th = min(th, lim);
    float v = aK.z;
    float r = ${R} + .055 + .03*sin(v*3.1416) + .012*sin(th*23. + v*2.);
    /* свёрнутый край кошмы толще */
    r += .10*smoothstep(lim-.10, lim, aK.y)*step(iEx.y, .999);
    p = vec3(sin(th)*r, v*${WALL + 0.04} - .06, cos(th)*r);
    if(iEx.y < .003) p.y = -4.;
    n = vec3(sin(th), .04, cos(th));
  } else if(k < 1.5){
    float half_ = 3.1416*iEx.z;
    th = 3.1416 + clamp(th - 3.1416, -half_, half_);
    float t = aK.z;
    vec2 a = roof(max(t, 0.)), b = roof(max(t, 0.)+.02);
    if(t < 0.) a += vec2(.06, 0.) + t*vec2(-.25, 2.4)*.9;
    vec2 d = normalize(b - a + 1e-5);
    vec2 nn = vec2(d.y, -d.x)*-1.; nn = nn.y < 0. ? -nn : nn;
    a += nn*(.055 + .01*sin(th*17.));
    p = vec3(sin(th)*a.x, a.y, cos(th)*a.x);
    if(iEx.z < .003) p.y = -4.;
    n = normalize(vec3(sin(th)*nn.x, nn.y, cos(th)*nn.x));
  } else if(k < 2.5){
    n = vec3(aK.w, 0., 1.-abs(aK.w));
    /* створки последней юрты распахиваются наружу перед камерой */
    if(abs(aK.w) < .25 && distance(iPos.xz, vec2(${HOME.x.toFixed(1)}, ${HOME.z.toFixed(1)})) < .5){
      float d = sign(aK.z - .5), a = uOpen*1.9, x = .43 - abs(p.x);
      p.x = d*(.43 - x*cos(a)); p.z += x*sin(a); n = vec3(-d*sin(a), 0., cos(a));
    }
    if(iEx.y < .003) p.y = -4.;
  } else {
    n = normalize(vec3(position.x, .7, position.z));
    if(iEx.z < .5) p.y = -4.;
  }
  mat2 M = turn(iPos.w);
  p.xz = M*p.xz; n.xz = M*n.xz;
  vW = p*iEx.x + iPos.xyz; vN = n; vK = vec4(k, th, aK.z, aK.w); vGlow = iEx.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
}`

const SHELL_FRAG = /* glsl */ `
uniform sampler2D uOrn;
varying vec3 vW, vN; varying vec4 vK; varying float vGlow;
void main(){
  vec3 r = normalize(vW - cameraPosition), n = normalize(vN);
  bool inside = dot(n, r) > 0. && vK.x < 1.5;
  float k = vK.x, th = vK.y, v = vK.z, u = th/6.2832;
  vec3 felt = vec3(.66,.61,.52), red = vec3(.30,.030,.026), ink = vec3(.055,.035,.045);
  float grain = fbm2(vec2(u*150., v*9.) + k*30.), fold = vn(vec2(u*38., v*1.6 + k*7.));
  vec3 alb = felt*(.80 + .28*grain);
  float thin = 1.;
  if(k < .5){
    /* стена: понизу запылена, поверху тканая лента с рогами */
    alb *= mix(vec3(.60,.52,.42), vec3(1.), smoothstep(-.02,.30,v));
    float b = (v - .70)/.24;
    if(b > 0. && b < 1.){
      float o = texture2D(uOrn, vec2(u*30., b)).r;
      alb = mix(red*(.8+.4*grain), felt*.98, smoothstep(.35,.65,o));
      alb = mix(alb, ink, 1.-smoothstep(.03,.05,min(b, 1.-b)));
    }
    /* верёвки поперёк стены */
    float rope = min(abs(v-.30), abs(v-.62));
    alb = mix(alb, vec3(.20,.13,.08), 1.-smoothstep(.007,.012,rope));
    thin = .75 + .25*smoothstep(.2, .8, tri(u*46. + v*1.3))*smoothstep(.2,.8,tri(u*46. - v*1.3));
  } else if(k < 1.5){
    /* крыша: нижний край зубцами с узором, сверху верёвки к земле */
    float b = v/.34, w = fract(u*16.), peak = 1. - abs(w*2.-1.);
    float tooth = peak*1.05 + .16;
    if(b > -.6 && b < tooth){
      float edge = smoothstep(.0,.05, tooth-b);
      float o = texture2D(uOrn, vec2(u*16., clamp(b*.92 + .02, 0., 1.))).r * step(b, .98);
      alb = mix(alb, mix(red*(.8+.4*grain), felt, smoothstep(.35,.65,o)), edge);
      if(b < .04) alb = mix(ink, alb, step(-.12, b));
    }
    float rope = min(tri(u*8. + v*.5), tri(u*8. - v*.5));
    alb = mix(alb, vec3(.22,.15,.09), (1.-smoothstep(.012,.028,rope))*.8);
    thin = .5;
  } else if(k < 2.5){
    /* дверь: резные створки */
    vec2 q = vec2(v, vK.w);
    alb = vec3(.215,.070,.032)*(.75+.5*vn(vW.xy*vec2(26.,3.)));
    if(abs(vK.w) < .5){
      vec2 leaf = vec2(fract(v*2.), th);
      vec2 e = min(leaf, 1.-leaf);
      float frame_ = smoothstep(.09,.13, min(e.x, e.y*1.6));
      float o = texture2D(uOrn, leaf*vec2(1.,2.)).r;
      alb = mix(alb, mix(vec3(.34,.115,.045), vec3(.60,.40,.16), smoothstep(.4,.6,o)), frame_*.9);
      alb *= mix(.35, 1., smoothstep(.0,.03, abs(v-.5)));
    }
    if(vK.w > .55 && vK.w < .65){
      /* косяки и притолока: резьба между двумя кантами */
      float e = min(th, 1.-th), o = texture2D(uOrn, vec2(v, th)).r;
      alb = mix(alb, mix(vec3(.30,.085,.036), vec3(.56,.35,.13), smoothstep(.4,.6,o)), smoothstep(.10,.15,e)*.9);
      alb *= mix(1., .45, smoothstep(.10,.12,e)*(1.-smoothstep(.13,.16,e)));
    }
    thin = .22;
  } else { alb = vec3(.26,.115,.05); thin = .35; }
  if(inside) n = -n;
  n = normalize(n + vec3((fold-.5)*.30, (grain-.5)*.10, (fold-.5)*.22)*step(k, 1.5));
  float mask = mix(.25, 1., sunMask(vW.xz));
  vec3 col = shade(alb, n, mask, vW);
  /* войлок немного просвечивает против солнца и светится изнутри ночью */
  float back = pow(max(dot(r, uSun), 0.), 3.)*uDisc;
  float fres = rimLight(n, r, 2.6);
  col += uLight*mask*(alb*back*.32 + fres*back*.55);
  if(inside) alb = mix(alb, vec3(dot(alb, vec3(.33))), .25)*.62;
  float lamp = (inside ? .045 : 1.)*vGlow*(k < .5 ? mix(1., .45, v)*mix(1.,thin,.8) : k < 1.5 ? mix(.62,.95,v)*(.8+.2*thin) : thin);
  /* к краям силуэта свет слабеет: юрта круглая, а не плоская */
  float facing = clamp(abs(dot(normalize(vN), r)), 0., 1.);
  lamp *= inside || k > 1.5 ? 1. : mix(.22, 1.02, smoothstep(.05, .95, facing))*(k < .5 ? 1. : .78);
  col += alb*vec3(2.35, .90, .27)*lamp*(.62 + .5*grain);
  gl_FragColor = vec4(air(col, vW, 1.), 1.);
}`

function shellGeometry() {
  const s = new Sheet()
  s.grid(120, 8, (u, v) => [0, 0, 0, 0, DOOR + u * (TAU - 2 * DOOR), v, 0])
  s.grid(120, 12, (u, v) => [0, 0, 0, 1, u * TAU, -0.09 + v * 1.09, 0])
  // дверь: створки, косяки и порог
  const w = 0.5
  const h = 1.5
  const z = R * Math.cos(DOOR) + 0.1
  for (const d of [0, 1]) s.grid(1, 1, (u, v) => [(u + d - 1) * w * 0.86, 0.06 + v * (h - 0.12), z - 0.05, 2, v, d ? 0.501 + u * 0.499 : u * 0.499, 0])
  const bar = (x0: number, x1: number, y0: number, y1: number) => {
    // лицо бруса резное: поперёк 0..1, вдоль в ширинах бруса
    const [w, l] = [x1 - x0, y1 - y0]
    s.grid(1, 1, (u, v) => [x0 + w * u, y0 + l * v, z + 0.06, 2, w > l ? v : u, w > l ? (u * w) / l : (v * l) / w, 0.6])
    for (const x of [x0, x1]) s.grid(1, 1, (u, v) => [x, y0 + (y1 - y0) * v, z + 0.06 - u * 0.22, 2, 0, 0, x < (x0 + x1) / 2 ? -1 : 1])
  }
  bar(-w - 0.09, -w + 0.05, -0.05, h + 0.12)
  bar(w - 0.05, w + 0.09, -0.05, h + 0.12)
  bar(-w - 0.14, w + 0.14, h - 0.02, h + 0.13)
  bar(-w, w, -0.05, 0.08)
  // круг и перекрестье шанырака над войлоком
  s.grid(40, 6, (u, v) => {
    const a = u * TAU
    const b = v * TAU
    const r = RING.r + 0.055 * Math.cos(b)
    return [Math.sin(a) * r, RING.h + 0.05 + 0.055 * Math.sin(b), Math.cos(a) * r, 3, 0, 0, 0]
  })
  for (const d of [0, 1])
    for (const o of [-0.16, 0, 0.16])
      s.grid(10, 4, (u, v) => {
        const l = Math.sqrt(RING.r * RING.r - o * o)
        const x = (u * 2 - 1) * l
        const b = v * TAU
        const y = RING.h + 0.08 + 0.26 * (1 - (x / l) ** 2) + 0.018 * Math.sin(b)
        const q = o + 0.02 * Math.cos(b)
        return d ? [q, y, x, 3, 0, 0, 0] : [x, y, q, 3, 0, 0, 0]
      })
  return s.into(new InstancedBufferGeometry(), 'aK')
}

/* ---------- остов: кереге, уыки, шанырак ---------- */
// aK.x: 0 планка решётки, 1 уык, 2 шанырак, 3 косяк двери, 4 бақан
const FRAME_VERT = /* glsl */ `${YURT_GLSL}
attribute vec4 aK, aO; uniform vec4 uAt, uStage; /* решётка, шанырак, уыки, дверь */ uniform float uPole, uSize;
varying vec3 vW, vN; varying vec2 vT;
void main(){
  float k = aK.x, t = aK.z; vec3 p, n;
  if(k < .5){
    /* решётка раскрывается гармошкой: угол планок меняется, длина нет */
    float phi = mix(1.49, .92, uStage.x), L = 2.036, c = cos(phi), s = sin(phi);
    float a = aK.y*15.97*c/.6058 + L*c*(aK.w > 0. ? t : 1.-t);
    float th = ${DOOR} + a/${R};
    float r = ${R} + aK.w*.012 + aO.y*.011;
    vec2 tang = vec2(-s*aK.w, c);
    float y = L*s*t;
    a = aO.x*.02;
    th += a*s/${R}; y -= a*c*aK.w;
    p = vec3(sin(th)*r, y, cos(th)*r);
    n = normalize(vec3(sin(th)*aO.y, -c*aK.w*aO.x*.6, cos(th)*aO.y) + vec3(cos(th),0.,-sin(th))*aO.x*s*.6);
  } else if(k < 1.5){
    float th = aK.y*6.2832, turnOrder = fract(aK.y*56.*.618);
    float e = clamp((uStage.z*1.22 - turnOrder)/.22, 0., 1.); e = e*e*(3.-2.*e);
    vec2 q = roof(t); q -= vec2(.03, .035);
    vec3 fin = vec3(sin(th)*q.x, q.y, cos(th)*q.x);
    float id = floor(aK.y*56. + .5);
    vec3 lie = vec3(-4.3 - mod(id, 9.)*.085, .07 + floor(id/9.)*.075, 1.7 - t*2.7);
    p = mix(lie, fin, e); p.y += sin(3.1416*e)*(1.1 + .5*t);
    vec3 side = normalize(mix(vec3(1.,0.,0.), vec3(cos(th),0.,-sin(th)), e));
    p += side*aO.x*.028 + vec3(0.,1.,0.)*aO.y*.028;
    n = normalize(side*aO.x + vec3(0.,1.,0.)*aO.y);
  } else if(k < 2.5){
    p = position; p.y += mix(-${(RING.h - 0.1).toFixed(2)}, 0., uStage.y) ; n = normalize(aO.xyz);
    /* пока круг поднимают, он чуть качается */
    p.y += position.x*.16*sin(uStage.y*9.)*(1.-uStage.y);
  } else if(k < 3.5){
    p = position; p.y = mix(-1.8, 0., uStage.w) + p.y; n = normalize(aO.xyz);
  } else {
    p = position; p.y = p.y*mix(.02, 1., uStage.y) - (1.-uPole)*3.4; n = normalize(aO.xyz);
  }
  p.xz = turn(uAt.w)*p.xz; n.xz = turn(uAt.w)*n.xz;
  vW = p*uSize + uAt.xyz; vN = n; vT = vec2(k, t);
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
}`

const FRAME_FRAG = /* glsl */ `
uniform float uIn;
varying vec3 vW, vN; varying vec2 vT;
void main(){
  vec3 n = normalize(vN), r = normalize(vW - cameraPosition);
  float g = vn(vec2(vT.y*46., vT.x*9. + dot(vW.xz, vec2(3.)))) ;
  vec3 wood = mix(vec3(.36,.185,.075), vec3(.50,.27,.115), g);
  if(vT.x > .5 && vT.x < 2.5) wood = mix(vec3(.33,.065,.030), vec3(.44,.105,.045), g);
  float mask = mix(.3, 1., sunMask(vW.xz))*(1.-uIn);
  if(uIn > .5) wood *= vec3(.62, .70, .8);
  vec3 col = shade(wood, n, mask, vW);
  float back = pow(max(dot(r, uSun), 0.), 3.)*uDisc;
  col += uLight*mask*rimLight(n, r, 2.)*(wood*.8 + .05)*(.3+2.*back);
  gl_FragColor = vec4(air(col, vW, 1.), 1.);
}`

export function frameGeometry() {
  const s = new Sheet()
  const extra: number[] = []
  const tube = (nu: number, f: (t: number, ox: number, oy: number) => number[]) => {
    const ring = [[1, 1], [-1, 1], [-1, -1], [1, -1], [1, 1]] as const
    s.grid(4, nu, (u, v) => {
      const [ox, oy] = ring[Math.round(u * 4)]!
      const q = f(v, ox, oy)
      extra.push(q[7] ?? ox, q[8] ?? oy, q[9] ?? 0, 0)
      return q
    })
  }
  const N = 40
  for (let i = 0; i < N; i++) for (const d of [1, -1]) tube(7, (t) => [0, 0, 0, 0, i / (N - 1), t, d])
  for (let i = 0; i < 56; i++) tube(9, (t) => [0, 0, 0, 1, i / 56, t, 0])
  tube(48, (t, ox, oy) => {
    const a = t * TAU
    const r = RING.r + ox * 0.045
    return [Math.sin(a) * r, RING.h - 0.02 + oy * 0.06, Math.cos(a) * r, 2, 0, t * 6, 0, Math.sin(a) * ox, oy, Math.cos(a) * ox]
  })
  for (const d of [0, 1])
    for (const o of [-0.16, 0, 0.16])
      tube(10, (t, ox, oy) => {
        const l = Math.sqrt(RING.r * RING.r - o * o)
        const x = (t * 2 - 1) * l
        const y = RING.h + 0.02 + 0.26 * (1 - (x / l) ** 2) + oy * 0.02
        const q = o + ox * 0.02
        return d ? [q, y, x, 2, 0, t, 0, ox, oy, 0] : [x, y, q, 2, 0, t, 0, 0, oy, ox]
      })
  const z = R * Math.cos(DOOR)
  for (const x of [-0.52, 0.52]) tube(1, (t, ox, oy) => [x + ox * 0.06, t * 1.6, z + oy * 0.08, 3, 0, t, 0, ox, 0, oy])
  for (const y of [0.05, 1.56]) tube(1, (t, ox, oy) => [(t * 2 - 1) * 0.6, y + ox * 0.05, z + oy * 0.08, 3, 0, t, 0, 0, ox, oy])
  tube(1, (t, ox, oy) => [ox * 0.03 + 0.05, t * (RING.h - 0.05), oy * 0.03, 4, 0, t, 0, ox, 0, oy])
  const g = s.into(new BufferGeometry(), 'aK')
  g.setAttribute('aO', new BufferAttribute(new Float32Array(extra), 4))
  return g
}

/* ---------- дым ---------- */
const SMOKE_VERT = /* glsl */ `
attribute vec4 iPos; varying vec2 vU; varying vec3 vW; varying float vS;
void main(){
  float t = position.y; vec3 c = iPos.xyz;
  c.y += t*8.5;
  float a = uTime*.22 + iPos.w*9.;
  c.xz += WIND*(t*t*5.2 + t*.6) + vec2(sin(a + t*3.1), cos(a*.8 + t*2.3))*t*.55;
  vec3 right = normalize(cross(vec3(0.,1.,0.), cameraPosition - c));
  c += right*position.x*(.13 + 1.5*pow(t, .8));
  vU = vec2(position.x, t); vW = c; vS = iPos.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(c, 1.);
}`
const SMOKE_FRAG = /* glsl */ `
uniform float uSmoke; varying vec2 vU; varying vec3 vW; varying float vS;
void main(){
  vec3 r = normalize(vW - cameraPosition);
  float t = vU.y, x = vU.x;
  float n = fbm(vec2(x*(.5+1.3*t) + vS*7., t*3.6 - uTime*.34));
  float a = (1.-smoothstep(.15, 1., abs(x + (n-.5)*.9))) * smoothstep(.22, .70, n) * smoothstep(0., .05, t) * pow(max(1.-t, 0.), 1.25);
  float back = pow(max(dot(r, uSun), 0.), 4.)*uDisc;
  vec3 col = mix(uMid, vec3(dot(uMid, vec3(.33))), .4)*.9 + uLight*(.18 + .5*back);
  col += vec3(1.,.42,.12)*uNight*(1.-smoothstep(0.,.25,t))*.35;
  gl_FragColor = vec4(air(col, vW, 1.), a*.62*uSmoke);
}`

export function createYurts(kit: MaterialKit) {
  const root = new Group()
  const orn = createOrnament()
  const all = [...YURTS, { x: GLADE.x, z: GLADE.z, turn: -0.62, s: 1 }]
  const n = all.length
  const iPos = new InstancedBufferAttribute(new Float32Array(n * 4), 4)
  const iEx = new InstancedBufferAttribute(new Float32Array(n * 4), 4)
  const floor = all.map((y) => groundAt(y.x, y.z) - 0.04)
  all.forEach((y, i) => {
    iPos.setXYZW(i, y.x, floor[i]!, y.z, y.turn)
    iEx.setXYZW(i, y.s, 1, 1, 0)
  })
  const shellGeo = shellGeometry()
  shellGeo.setAttribute('iPos', iPos)
  shellGeo.setAttribute('iEx', iEx)
  shellGeo.instanceCount = n
  const open = { value: 0 }
  const shell = new Mesh(shellGeo, kit.make({ vertexShader: SHELL_VERT, fragmentShader: SHELL_FRAG, uniforms: { uOrn: { value: orn }, uOpen: open } }))

  const frameGeo = frameGeometry()
  const frame = (y: { x: number; z: number; turn: number }, floorY: number, inside = 0, s = 1) => {
    const m = kit.make({
      vertexShader: FRAME_VERT,
      fragmentShader: FRAME_FRAG,
      uniforms: { uAt: { value: new Vector4(y.x, floorY, y.z, y.turn) }, uStage: { value: new Vector4(1, 1, 1, 1) }, uPole: { value: 0 }, uIn: { value: inside }, uSize: { value: s } },
    })
    return new Mesh(frameGeo, m)
  }
  // список цен: на двоих, семейная, у воды
  const picked = [0, 0, 0]
  const glade = frame(all[n - 1]!, floor[n - 1]!)
  // остов последней юрты виден изнутри
  const inner = frame(HOME, floor[5]!, 1, 1.08)

  const smokeSheet = new Sheet()
  smokeSheet.grid(4, 14, (u, v) => [u * 2 - 1, v, 0, 0, 0, 0, 0])
  const smokeGeo = smokeSheet.into(new InstancedBufferGeometry(), 'aNone')
  const from = [0, 2, 3, 5, 7]
  const sPos = new InstancedBufferAttribute(new Float32Array(from.length * 4), 4)
  from.forEach((k, i) => sPos.setXYZW(i, all[k]!.x, floor[k]! + 3.1 * all[k]!.s, all[k]!.z, i * 0.31 + 0.1))
  smokeGeo.setAttribute('iPos', sPos)
  const homeSmoke = sPos.getY(3)
  smokeGeo.instanceCount = from.length
  const smoke = new Mesh(smokeGeo, kit.make({ vertexShader: SMOKE_VERT, fragmentShader: SMOKE_FRAG, transparent: true, depthWrite: false, uniforms: { uSmoke: { value: 1 } } }))
  smoke.renderOrder = 200
  root.add(shell, glade, inner, smoke)
  root.children.forEach((o) => (o.frustumCulled = false))

  return {
    root,
    ornament: orn,
    homeFloor: floor[5]!,
    update(cam: PerspectiveCamera, p: number, night: number) {
      // сборка юрты на поляне
      const wall = clamp01((p - 0.366) / 0.03)
      const top = clamp01((p - 0.388) / 0.026)
      const st = (glade.material as ReturnType<MaterialKit['make']>).uniforms
      ;(st.uStage!.value as Vector4).set(step(0.292, 0.322, p), step(0.314, 0.338, p), clamp01((p - 0.333) / 0.036), step(0.282, 0.296, p))
      st.uPole!.value = 1 - step(0.366, 0.374, p)
      glade.visible = p > 0.2 && p < 0.5
      inner.visible = p > 0.84
      ;(inner.material as ReturnType<MaterialKit['make']>).uniforms.uPole!.value = 0
      open.value = step(0.868, 0.898, p)
      // дым от очага не закрывает звёзды в шаныраке
      sPos.setY(3, p > 0.905 ? -200 : homeSmoke)
      sPos.needsUpdate = true
      const lamp = Math.max(night, 0.55 * (1 - step(0.0, 0.075, p)), 0.4 * step(0.52, 0.62, p))
      for (let i = 0; i < n; i++) {
        let k = lamp * (0.8 + 0.2 * Math.sin(i * 2.7))
        if (i >= 5 && i < 8) {
          const on = (picked[i - 5]! += ((chosen.i === i - 5 ? 1 : 0) - picked[i - 5]!) * 0.09)
          k += on * 0.9
        }
        iEx.setW(i, k)
      }
      iEx.setXYZW(n - 1, 1, wall * (2 - wall), top * (2 - top), night)
      iEx.needsUpdate = true
    },
    dispose() {
      shellGeo.dispose()
      frameGeo.dispose()
      smokeGeo.dispose()
      orn.dispose()
    },
  }
}
