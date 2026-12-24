import { BufferAttribute, BufferGeometry, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Vector4, type Texture } from 'three'
import type { MaterialKit } from './kit'
import { FIRE, HOME, WATER } from './layout'
import { clamp01, step } from './progress'
import { groundAt } from './terrain'
import { fireLit } from './tiger'

/** Гладкие предметы: сетка с нормалями. aM — вид, u, v, случайное. */
export class Soft {
  pos: number[] = []
  mat: number[] = []
  index: number[] = []
  grid(nu: number, nv: number, kind: number, seed: number, f: (u: number, v: number) => [number, number, number], flip = false) {
    const base = this.pos.length / 3
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        this.pos.push(...f(i / nu, j / nv))
        this.mat.push(kind, i / nu, j / nv, seed)
      }
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const a = base + j * (nu + 1) + i
        const [b, c, d] = [a + 1, a + nu + 1, a + nu + 2]
        if (flip) this.index.push(a, c, b, b, c, d)
        else this.index.push(a, b, c, b, d, c)
      }
  }
  /** Подушка: мягкий брусок. turn — поворот вокруг вертикали. */
  pillow(kind: number, seed: number, c: [number, number, number], s: [number, number, number], turn: number, round = 0.32) {
    const [cs, sn] = [Math.cos(turn), Math.sin(turn)]
    const soft = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e)
    this.grid(28, 12, kind, seed, (u, v) => {
      const a = u * Math.PI * 2
      const b = (v - 0.5) * Math.PI
      const r = soft(Math.cos(b), round)
      const [x, y, z] = [(soft(Math.cos(a), round) * r * s[0]) / 2, (soft(Math.sin(b), round * 1.6) * s[1]) / 2, (soft(Math.sin(a), round) * r * s[2]) / 2]
      return [c[0] + cs * x + sn * z, c[1] + y, c[2] - sn * x + cs * z]
    })
  }
  log(kind: number, seed: number, a: [number, number, number], b: [number, number, number], r: number) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const
    const l = Math.hypot(...d)
    const n = d.map((v) => v / l) as [number, number, number]
    const x = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [n[2], 0, -n[0]]
    const m = Math.hypot(...x)
    const e = x.map((v) => v / m) as [number, number, number]
    const f = [n[1] * e[2] - n[2] * e[1], n[2] * e[0] - n[0] * e[2], n[0] * e[1] - n[1] * e[0]] as const
    this.grid(10, 7, kind, seed, (u, v) => {
      const q = u * Math.PI * 2
      const end = v === 0 || v === 1 ? 0.02 : 1
      const t = clamp01((v - 1 / 7) / (5 / 7))
      const k = r * end * (1 + 0.12 * Math.sin(q * 3 + seed * 9) + 0.08 * Math.sin(t * 9 + seed))
      return [0, 1, 2].map((i) => a[i]! + d[i]! * t + (e[i]! * Math.cos(q) + f[i]! * Math.sin(q)) * k) as [number, number, number]
    })
  }
  stone(seed: number, c: [number, number, number], r: number) {
    this.grid(12, 8, 3, seed, (u, v) => {
      const a = u * Math.PI * 2
      const b = (v - 0.5) * Math.PI
      const k = r * (1 + 0.16 * Math.sin(a * 2 + seed * 7) + 0.1 * Math.sin(b * 3 + seed * 3 + a))
      return [c[0] + Math.cos(a) * Math.cos(b) * k * 1.15, c[1] + Math.sin(b) * k * 0.72, c[2] + Math.sin(a) * Math.cos(b) * k]
    })
  }
  into() {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3))
    g.setAttribute('aM', new BufferAttribute(new Float32Array(this.mat), 4))
    g.setIndex(this.index)
    g.computeVertexNormals()
    return g
  }
}

const VERT = /* glsl */ `attribute vec4 aM; uniform vec4 uAt; uniform float uSize;
varying vec3 vW, vN, vL; varying vec4 vM;
void main(){
  float c = cos(uAt.w), s = sin(uAt.w); mat2 R = mat2(c, -s, s, c);
  vec3 p = position*uSize, n = normal; p.xz = R*p.xz; n.xz = R*n.xz;
  vW = p + uAt.xyz; vN = n; vM = aM; vL = position;
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
}`

// виды: 0 пол с коврами, 1 узорная ткань, 2 войлочная стопка, 3 камень, 4 полено, 5 резной сундук, 6 настенный ковёр
const FRAG = /* glsl */ `uniform sampler2D uOrn; uniform float uIn, uBurn; varying vec3 vW, vN, vL; varying vec4 vM;
const vec3 RED = vec3(.235,.030,.030), CREAM = vec3(.66,.60,.50), INK = vec3(.045,.032,.045), OCHRE = vec3(.46,.27,.090), BLUE = vec3(.040,.095,.175);
float orn(vec2 q){ return smoothstep(.35, .65, texture2D(uOrn, q).r); }
void main(){
  vec3 r = normalize(vW - cameraPosition), n = normalize(vN);
  if(dot(n, r) > 0.) n = -n;
  float k = vM.x, u = vM.y, v = vM.z, seed = vM.w;
  float wool = vn(vW.xz*70. + vW.y*50.)*.6 + vn(vW.xz*190. + vW.y*130.)*.4;
  vec3 alb = vec3(.3), glow = vec3(0.);
  if(k < .5){
    /* круглый ковёр вокруг очага: полосы узора */
    float d = length(vL.xz), a = atan(vL.x, vL.z)/6.2832 + .5;
    alb = mix(vec3(.20,.045,.035), vec3(.26,.070,.045), vn(vL.xz*5.));
    if(d < .74) alb = mix(vec3(.085,.070,.062), vec3(.16,.135,.115), vn(vL.xz*22.));
    else if(d < .92){ float z = tri(a*32.); alb = mix(INK, OCHRE, smoothstep(.45,.55, z*.8 + (d-.74)/.18*.25)); }
    else if(d < 1.72){ float o = orn(vec2(a*9., (d-.92)/.80)); alb = mix(RED, CREAM, o); }
    else if(d < 1.90){ float z = tri(a*56.); alb = mix(CREAM, INK, smoothstep(.45,.55, abs(z - (d-1.72)/.18))); }
    else if(d < 2.56){ float o = orn(vec2(a*14., 1.-(d-1.90)/.66)); alb = mix(BLUE, mix(CREAM, OCHRE, step(.5, fract(a*7.))), o); }
    else { float z = tri(a*70.); alb = mix(RED, INK, step(.5, z)*.7); }
    if(d > .74) alb *= .74 + .5*wool;
  } else if(k < 1.5){
    float o = orn(vec2(u*mix(5., 9., fract(seed*3.)), v*1.5 - .25));
    vec3 base = seed < .34 ? RED : seed < .67 ? BLUE : vec3(.24,.10,.035);
    alb = mix(base, seed < .5 ? CREAM : OCHRE, o*smoothstep(.12,.2,v)*(1.-smoothstep(.80,.88,v)))*(.74 + .5*wool);
  } else if(k < 2.5){
    vec3 c = seed < .2 ? RED : seed < .4 ? CREAM : seed < .6 ? OCHRE : seed < .8 ? BLUE : vec3(.34,.13,.06);
    alb = c*(.72 + .5*wool)*(.86 + .14*sin(u*90.));
  } else if(k < 3.5){
    alb = mix(vec3(.10,.092,.088), vec3(.22,.205,.190), vn(vW.xz*14. + vW.y*9. + seed*7.))*(.8+.4*vn(vW.xy*60.));
  } else if(k < 4.5){
    float g = vn(vec2(u*16., v*3. + seed*9.));
    alb = mix(vec3(.050,.032,.022), vec3(.16,.095,.050), g);
    /* жар в трещинах со стороны огня */
    float hot = smoothstep(.45, .0, length(vL.xz))*smoothstep(.42, .62, vn(vec2(u*9. + seed*5., v*15.) + uTime*.15));
    glow = vec3(3.6, .85, .10)*hot*uBurn*(.7 + .3*sin(uTime*2. + v*9.));
  } else if(k < 5.5){
    vec2 q = vec2(vL.x*2.2, vL.y*3.2);
    float o = orn(q);
    alb = mix(vec3(.24,.060,.028), vec3(.56,.33,.10), o*.85)*(.8 + .4*vn(vec2(vL.x*4., vL.y*40.)));
    alb *= mix(.5, 1., smoothstep(0., .05, abs(vL.y - .33)));
  } else {
    float e = min(min(u, 1.-u)*2.2, min(v, 1.-v));
    float o = orn(vec2(u*4., v));
    alb = mix(vec3(.24,.028,.030), CREAM, o);
    if(e < .13) alb = mix(INK, OCHRE, smoothstep(.45,.55, tri(u*30. + v*12.)));
    alb *= .74 + .5*wool;
  }
  float mask = mix(.35, 1., sunMask(vW.xz))*(1.-uIn);
  vec3 col = shade(alb, n, mask, vW);
  /* внутри от войлока отражается тёплый свет */
  col += alb*vec3(.40,.20,.095)*uFire.w*uIn*(.55 + .45*n.y);
  col += alb*vec3(1.,.42,.12)*uFire.w*rimLight(n, r, 3.)*.22;
  gl_FragColor = vec4(air(col + glow, vW, 1.), 1.);
}`

const FLAME_VERT = /* glsl */ `attribute vec4 iPos; attribute float iLit; varying vec2 vU; varying float vL, vS; varying vec3 vW;
void main(){
  vec3 c = iPos.xyz; vec3 to = cameraPosition - c; to.y = 0.; vec3 right = normalize(cross(vec3(0.,1.,0.), to));
  float h = iPos.w*mix(.25, 1., iLit);
  c += right*position.x*h*.74 + vec3(0., (position.y*.5+.5)*h*1.35 - .06, 0.) + normalize(to)*.05;
  vU = position.xy*vec2(1., .5) + vec2(0., .5); vL = iLit; vS = iPos.x; vW = c;
  gl_Position = projectionMatrix * viewMatrix * vec4(c, 1.);
}`
const FLAME_FRAG = /* glsl */ `varying vec2 vU; varying float vL, vS; varying vec3 vW;
void main(){
  if(vL < .004) discard;
  float t = uTime*1.25 + vS, y = vU.y;
  /* языки: шум бежит вверх и сужается к вершине */
  float n = fbm(vec2(vU.x*2.1 + sin(t*1.3)*.12, y*1.9 - t*1.7));
  float n2 = fbm(vec2(vU.x*5.2 + 7., y*3.6 - t*3.1));
  float x = vU.x + (n - .5)*1.0*y + sin(t*2.1 + y*5.)*.06*y;
  /* три языка разной высоты */
  float tongues = .62 + .38*cos(x*8.2 + sin(t*.9)*1.4 + n*2.);
  y = mix(y, y/max(tongues, .25), smoothstep(.12, .7, y)*.75);
  float body = 1. - abs(x)/(max(.62*pow(max(1.-y, 0.), .75)*(.55 + .75*smoothstep(0., .22, y)), .001));
  float a = body*1.25 + (n2 - .52)*1.5*(.3 + y) - y*.35;
  float outer = smoothstep(.02, .42, a), core = smoothstep(.38, 1.05, a)*(1.-smoothstep(.25,.85,y));
  vec3 col = mix(vec3(1.9, .34, .035), vec3(3.4, 1.35, .24), smoothstep(.15, .75, a)); col = mix(col, vec3(4.6, 3.0, 1.15), core);
  col += vec3(.05,.12,.5)*smoothstep(.16, .0, y)*outer;
  gl_FragColor = vec4(col*outer*vL, outer*vL*.35);
}`

const SPARK_VERT = /* glsl */ `attribute vec4 aS; uniform vec4 uAt[2]; varying float vA; varying vec2 vU;
void main(){
  vec4 at = uAt[int(aS.x + .5)]; vec3 r = h33(vec3(aS.yz*57., aS.x + 2.));
  float life = 1.7 + 1.9*r.x, k = fract(uTime/life + r.y);
  float id = floor(uTime/life + r.y); r = fract(r + h33(vec3(id, aS.y*9., aS.z*7.)));
  float up = (aS.x < .5 ? 3.6 : 1.9)*(.5 + .7*r.z);
  vec3 p = at.xyz + vec3((r.x-.5)*.35, .25 + k*up, (r.y-.5)*.35);
  p.xz += vec2(sin(k*7. + r.x*20.), cos(k*6. + r.y*20.))*.22*k + (aS.x < .5 ? WIND*k*k*.9 : vec2(0.));
  vA = (1.-k)*smoothstep(0., .06, k)*at.w*step(.25, fract(r.x*7.));
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vU = position.xy; float d = length(p - cameraPosition);
  gl_Position = projectionMatrix * viewMatrix * vec4(p + (right*position.x + u*position.y)*(.006 + .0011*d), 1.);
}`
const SPARK_FRAG = /* glsl */ `varying float vA; varying vec2 vU;
void main(){ gl_FragColor = vec4(vec3(3.4, 1.25, .28)*vA*exp(-dot(vU,vU)*3.2), 1.); }`

function campfire() {
  const s = new Soft()
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.2 * Math.sin(i * 3)
    s.stone(i * 0.37, [Math.sin(a) * 0.56, 0.06, Math.cos(a) * 0.56], 0.13 + 0.03 * Math.sin(i * 5))
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.35
    s.log(4, i * 0.41, [Math.sin(a) * 0.46, 0.07, Math.cos(a) * 0.46], [Math.sin(a + 2.9) * 0.05, 0.34, Math.cos(a + 2.9) * 0.05], 0.052)
  }
  return s.into()
}

/** Вокруг костра: бревно, войлок с подушками, дрова и камни у кромки воды. Координаты от костра. */
function shore(ground: number) {
  const s = new Soft()
  const y = (x: number, z: number) => groundAt(FIRE.x + x, FIRE.z + z) - ground
  const log = (seed: number, ax: number, az: number, bx: number, bz: number, r: number, up = 0) =>
    s.log(4, seed, [ax, y(ax, az) + r * 0.8 + up, az], [bx, y(bx, bz) + r * 0.8 + up, bz], r)
  log(0.3, -1.5, -1.75, 0.55, -2.25, 0.19)
  for (let i = 0; i < 9; i++) {
    const row = i < 4 ? 0 : i < 7 ? 1 : 2
    const x = 2.9 + (i - [0, 4, 7][row]!) * 0.17 + row * 0.085
    log(i * 0.29, x, 0.1 + 0.05 * Math.sin(i * 5), x + 0.03 * Math.sin(i * 3), 1.05 + 0.06 * Math.cos(i * 4), 0.082, row * 0.14)
  }
  const mat = (seed: number, x: number, z: number, turn: number) => {
    // войлок лежит по земле, а не висит над склоном
    const from = s.pos.length
    s.pillow(1, seed, [x, 0.03, z], [1.75, 0.07, 0.95], turn, 0.12)
    for (let i = from; i < s.pos.length; i += 3) s.pos[i + 1]! += y(s.pos[i]!, s.pos[i + 2]!)
    const [cx, cz] = [x + Math.cos(turn) * 0.58, z - Math.sin(turn) * 0.58]
    s.pillow(1, (seed + 0.4) % 1, [cx, y(cx, cz) + 0.17, cz], [0.42, 0.22, 0.62], turn, 0.4)
  }
  mat(0.1, 1.35, 1.95, 0.75)
  mat(0.5, 1.85, -1.15, -0.85)
  // камни ищут себе место у воды; несколько лежат кучками
  let n = 0
  for (let i = 0; i < 900 && n < 46; i++) {
    const a = i * 2.399963
    const r = 3 + ((i * 0.754878) % 1) * 17
    const [x, z] = [Math.sin(a) * r, Math.cos(a) * r]
    const h = y(x, z) + ground - WATER
    if (h < -0.12 || h > 0.3 || Math.sin(x * 0.8 + 1) * Math.sin(z * 0.9) < 0.12) continue
    const size = 0.09 + 0.3 * Math.pow((i * 0.56984) % 1, 3)
    s.stone((i * 0.37) % 5, [x, h + WATER - ground + size * 0.2, z], size)
    n++
  }
  return s.into()
}

/** Убранство: дверь по +z, почётное место напротив неё. */
function interior() {
  const s = new Soft()
  s.grid(96, 24, 0, 0, (u, v) => {
    const a = u * Math.PI * 2
    const r = v * 2.92
    return [Math.sin(a) * r, 0.012 + (r > 0.78 ? 0.03 : 0), Math.cos(a) * r]
  })
  // настенный ковёр
  s.grid(40, 8, 6, 0, (u, v) => {
    const a = Math.PI + (u - 0.5) * 1.5
    const r = 2.8 - 0.02 * Math.sin(u * 40)
    return [Math.sin(a) * r, 0.42 + v * 1.12 - 0.03 * Math.sin(u * Math.PI), Math.cos(a) * r]
  })
  // сундук и стопка одеял (көрпе)
  s.pillow(5, 0, [0, 0.33, -2.2], [1.25, 0.6, 0.52], 0, 0.1)
  ;[0.1, 0.5, 0.3, 0.7, 0.9, 0.15].forEach((c, i) => s.pillow(2, c, [0.02 * Math.sin(i * 4), 0.69 + i * 0.105, -2.2], [1.08 - i * 0.02, 0.115, 0.46], 0.03 * Math.sin(i * 7), 0.22))
  // лежанки с подушками вдоль стен
  for (const d of [1, -1]) {
    const face = (off: number) => d * (1.82 + off)
    const at = (r: number, off: number, y: number): [number, number, number] => [Math.sin(face(off)) * r, y, Math.cos(face(off)) * r]
    s.pillow(1, d > 0 ? 0.2 : 0.55, at(2.2, 0, 0.2), [1.95, 0.32, 0.82], face(0), 0.16)
    s.pillow(2, d > 0 ? 0.9 : 0.1, at(2.2, 0, 0.4), [1.9, 0.12, 0.78], face(0), 0.2)
    ;[-0.3, 0, 0.3].forEach((o, i) => s.pillow(1, [0.1, 0.5, 0.8][(i + (d > 0 ? 0 : 1)) % 3]!, at(2.5, o, 0.62), [0.56, 0.38, 0.2], face(o), 0.42))
  }
  // низкие подушки у очага
  s.pillow(1, 0.1, [-1.12, 0.11, -0.95], [0.62, 0.15, 0.62], 0.8, 0.3)
  s.pillow(1, 0.75, [1.12, 0.11, -0.95], [0.62, 0.15, 0.62], -0.8, 0.3)
  return s.into()
}

/** Костёр на берегу, очаг и убранство юрты. Огонь один на сцену: когда камера входит, он переходит в очаг. */
export function createHearth(kit: MaterialKit, orn: Texture, homeFloor: number) {
  const root = new Group()
  const ground = groundAt(FIRE.x, FIRE.z)
  let floor = homeFloor
  for (let i = 0; i < 24; i++) for (const r of [0.8, 1.6, 2.6]) floor = Math.max(floor, groundAt(HOME.x + Math.sin(i) * r, HOME.z + Math.cos(i) * r) + 0.02)
  const burn: [{ value: number }, { value: number }] = [{ value: 0 }, { value: 0 }]
  const item = (g: BufferGeometry, at: [number, number, number, number], size: number, inside: number, k: 0 | 1) => {
    const m = new Mesh(g, kit.make({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uOrn: { value: orn }, uAt: { value: at }, uSize: { value: size }, uIn: { value: inside }, uBurn: burn[k] } }))
    m.frustumCulled = false
    root.add(m)
    return m
  }
  const stones = campfire()
  const camp = item(stones, [FIRE.x, ground, FIRE.z, 0], 1.15, 0, 0)
  const banks = shore(ground)
  const bank = item(banks, [FIRE.x, ground, FIRE.z, 0], 1, 0, 0)
  const rooms = interior()
  const room = item(rooms, [HOME.x, floor, HOME.z, HOME.turn], 1.06, 1, 1)
  const hearth = item(stones, [HOME.x, floor + 0.02, HOME.z, 1], 0.9, 1, 1)

  const quad = new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)
  const fg = new InstancedBufferGeometry()
  fg.setAttribute('position', quad)
  fg.setIndex([0, 1, 2, 0, 2, 3])
  fg.setAttribute('iPos', new InstancedBufferAttribute(new Float32Array([FIRE.x, ground + 0.12, FIRE.z, 0.95, HOME.x, floor + 0.14, HOME.z, 0.56]), 4))
  const lit = new InstancedBufferAttribute(new Float32Array(2), 1)
  fg.setAttribute('iLit', lit)
  fg.instanceCount = 2
  // предумноженная прозрачность: пламя светит и слегка закрывает фон
  const flame = new Mesh(fg, kit.make({ vertexShader: FLAME_VERT, fragmentShader: FLAME_FRAG, transparent: true, depthWrite: false, premultipliedAlpha: true, blending: 1 }))
  const sg = new InstancedBufferGeometry()
  sg.setAttribute('position', quad)
  sg.setIndex([0, 1, 2, 0, 2, 3])
  const N = 110
  sg.setAttribute('aS', new InstancedBufferAttribute(new Float32Array(Array.from({ length: N }, (_, i) => [i < 74 ? 0 : 1, (i * 0.618) % 1, (i * 0.377) % 1, 0]).flat()), 4))
  sg.instanceCount = N
  const sparkAt = [new Vector4(FIRE.x, ground, FIRE.z, 0), new Vector4(HOME.x, floor, HOME.z, 0)]
  const sparks = new Mesh(sg, kit.make({ vertexShader: SPARK_VERT, fragmentShader: SPARK_FRAG, transparent: true, depthWrite: false, blending: 2, uniforms: { uAt: { value: sparkAt } } }))
  flame.frustumCulled = sparks.frustumCulled = false
  flame.renderOrder = 410
  sparks.renderOrder = 411
  root.add(flame, sparks)
  return {
    root,
    /** высота земли под костром */
    camp: ground,
    update(p: number, time: number) {
      const out = fireLit(p) * (1 - step(0.955, 0.965, p))
      const inn = step(0.88, 0.92, p)
      root.visible = p > 0.7
      camp.visible = bank.visible = p < 0.965
      room.visible = hearth.visible = p > 0.85
      const flick = 0.86 + 0.09 * Math.sin(time * 9.1) + 0.05 * Math.sin(time * 23.7 + 1) + 0.05 * Math.sin(time * 4.3)
      lit.setX(0, out)
      lit.setX(1, inn)
      lit.needsUpdate = true
      flame.visible = sparks.visible = out + inn > 0.004
      sparkAt[0]!.w = out
      sparkAt[1]!.w = inn
      burn[0].value = out
      burn[1].value = inn
      // свет переезжает в юрту, пока камера проходит дверь
      const k = step(0.9, 0.918, p)
      const f = kit.shared.uFire.value
      if (k < 0.5) f.set(FIRE.x, ground + 0.75, FIRE.z, out * (1 - k * 2) * 1.5 * flick)
      else f.set(HOME.x, floor + 0.62, HOME.z, inn * (k * 2 - 1) * flick)
    },
    dispose: () => [stones, banks, rooms, fg, sg].forEach((g) => g.dispose()),
  }
}
