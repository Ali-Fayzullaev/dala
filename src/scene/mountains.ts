import { BufferGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, PlaneGeometry } from 'three'
import type { MaterialKit } from './kit'
import { lerp, step } from './progress'

const fract = (v: number) => v - Math.floor(v)
const grad = (ix: number, iy: number, dx: number, dy: number) => {
  const a = fract(Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453) * Math.PI * 2
  return Math.cos(a) * dx + Math.sin(a) * dy
}
const noise = (x: number, y: number) => {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10)
  const w = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
  const n = lerp(lerp(grad(ix, iy, fx, fy), grad(ix + 1, iy, fx - 1, fy), u), lerp(grad(ix, iy + 1, fx, fy - 1), grad(ix + 1, iy + 1, fx - 1, fy - 1), u), w)
  return 0.5 + n * 0.72
}
/** Острые гребни: каждая октава сильнее там, где уже высоко. */
const ridged = (x: number, y: number, oct: number) => {
  let s = 0
  let a = 0.5
  let w = 1
  for (let i = 0; i < oct; i++) {
    let n = 1 - Math.abs(noise(x, y) * 2 - 1)
    n *= n * w
    w = Math.min(1, n * 1.9)
    s += n * a
    a *= 0.5
    const nx = x * 1.62 + y * 1.21 + 5.3
    y = -x * 1.21 + y * 1.62 + 1.7
    x = nx
  }
  return s
}

type Layer = { z: number; h: number; w: number; scale: number; seed: number; mul: number; snow: number }

/** Седловина под солнцем: здесь рассвет выходит из-за хребта. */
const saddle = (x: number, z: number, azimuth: number, width: number, depth: number) => {
  const a = (Math.atan2(x, -z) * 180) / Math.PI - azimuth
  return 1 - depth * Math.exp(-(a * a) / (width * width))
}

/** Главная вершина и плечи дальней гряды: азимут, ширина в градусах, высота. */
const SUMMITS: Record<1 | 3, [number, number, number][]> = {
  1: [
    [-10, 9, 1],
    [-27, 9, 0.7],
    [-46, 14, 0.85],
    [38, 10, 0.72],
    [58, 12, 0.6],
  ],
  3: [
    [22, 11, 1],
    [40, 12, 0.72],
    [6, 7, 0.46],
    [-34, 12, 0.62],
    [-56, 14, 0.7],
  ],
}
const massif = (x: number, z: number, id: 1 | 3) => {
  const a = (Math.atan2(x, -z) * 180) / Math.PI
  return SUMMITS[id].reduce((m, [c, w, h]) => Math.max(m, h * Math.exp(-Math.pow(Math.abs(a - c) / w, 1.35))), 0.3)
}

/* ---------- v1: настоящий рельеф ---------- */
const RELIEF: Layer[] = [
  { z: -3300, h: 1180, w: 4300, scale: 820, seed: 3, mul: 1, snow: 0.36 },
  { z: -2050, h: 500, w: 2900, scale: 560, seed: 21, mul: 1, snow: 0.86 },
  { z: -1240, h: 225, w: 1900, scale: 380, seed: 47, mul: 1, snow: 9 },
  { z: -790, h: 104, w: 1300, scale: 270, seed: 71, mul: 1, snow: 9 },
]

/** Для ковыля: две мягкие далёкие гряды, ближе только холмы-силуэты. */
const RELIEF_FAR: Layer[] = [
  { z: -4000, h: 1120, w: 5200, scale: 980, seed: 12, mul: 1, snow: 0.34 },
  { z: -2700, h: 330, w: 3700, scale: 640, seed: 34, mul: 1, snow: 9 },
]

function reliefGeometry(l: Layer, azimuth: number, id: 1 | 3) {
  const main = l.h > 1000
  const nx = main ? 560 : 420
  const nz = main ? 120 : 64
  const depth = l.h * 2.9
  const pos = new Float32Array((nx + 1) * (nz + 1) * 3)
  const index: number[] = []
  let k = 0
  for (let j = 0; j <= nz; j++) {
    const v = j / nz
    for (let i = 0; i <= nx; i++) {
      const x = (i / nx - 0.5) * 2 * l.w
      const z = l.z + (0.62 - v) * depth
      const wx = x / l.scale + l.seed
      const wz = z / l.scale + l.seed * 1.7
      const wob = noise(wx * 1.7, wz * 1.7) * 0.5
      const env = Math.pow(Math.sin(Math.PI * Math.min(1, v * 0.8 + 0.0)), 1.25)
      const far = main
      const big = far ? massif(x, l.z, id) * 0.84 : 0.3 + 0.85 * noise(x / (l.scale * 1.9) + l.seed * 3, 3.3)
      const r = ridged(wx + wob, wz * 0.8 + wob, 6)
      const s = saddle(x, l.z, azimuth, 11, 0.66)
      pos[k++] = x
      pos[k++] = -26 + l.h * env * s * (far ? big * (0.52 + r * 0.86) : big * 0.62 + r * 0.66)
      pos[k++] = z
      if (i < nx && j < nz) {
        const a = j * (nx + 1) + i
        index.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1)
      }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

const RELIEF_VERT = /* glsl */ `varying vec3 vW; varying vec3 vN;
void main(){ vW = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`

const RELIEF_FRAG = /* glsl */ `varying vec3 vW; varying vec3 vN; uniform vec3 uL; /* высота, снег, номер */
void main(){
  vec3 n = normalize(vN);
  float h = (vW.y + 26.) / uL.x;
  float a = fbm(vW.xy*vec2(.9,1.6)/uL.x*7. + uL.z);
  float b = fbm2(vW.xz/uL.x*16.);
  float c = fbm(vW.xy*vec2(1.,.45)/uL.x*22. + uL.z);
  n = normalize(n + vec3((b-.5)*.5 + (c-.5)*.9, 0., (a-.5)*.5));
  vec3 rock = mix(vec3(.15,.150,.235), vec3(.285,.215,.205), smoothstep(.3,.7,a*.5+c*.5));
  vec3 grass = mix(vec3(.12,.17,.12), vec3(.24,.23,.12), b);
  vec3 alb = mix(grass, rock, smoothstep(.12,.42, h + (a-.5)*.4 + (1.-n.y)*.35));
  float s = smoothstep(uL.y-.01, uL.y+.045, h + (n.y-.55)*.55 + (a-.5)*.34);
  alb = mix(alb, vec3(.80,.80,.86), s);
  float d = dot(n, uSun)*.5+.5;
  /* боковой тёплый свет на склонах, обращённых к солнцу */
  #if V == 1
  /* мазок ложится плоскостями: две ступени с узким переходом */
  float dd = d + (c-.5)*.16;
  float side = smoothstep(.44, .50, dd)*.5 + smoothstep(.62,.68,dd)*.5;
#else
  float side = smoothstep(.36, .60, d)*.55 + smoothstep(.6,.78,d)*.45;
#endif
  vec3 col = alb * (uAmb*(.55+.35*n.y) + uLight*side*mix(.55,.95,uLit));
  #if V == 3
  col = mix(vec3(dot(col, vec3(.33))), col, .8);
#endif
  gl_FragColor = vec4(air(col, vW, V == 3 ? .62 : 1.), 1.);
}`

/* ---------- v2 и v3: вырезанные планы ---------- */
type Cut = { z: number; h: number; cell: number; seed: number; mul: number }
const CUTS: Record<2 | 3, Cut[]> = {
  2: [
    { z: -3500, h: 1500, cell: 900, seed: 4, mul: 0.95 },
    { z: -2500, h: 880, cell: 640, seed: 17, mul: 0.95 },
    { z: -1700, h: 460, cell: 450, seed: 33, mul: 1 },
    { z: -1120, h: 235, cell: 330, seed: 58, mul: 1 },
    { z: -760, h: 112, cell: 240, seed: 91, mul: 1 },
  ],
  3: [
    { z: -1950, h: 190, cell: 700, seed: 42, mul: 1.0 },
    { z: -1480, h: 122, cell: 520, seed: 57, mul: 1.0 },
    { z: -1100, h: 72, cell: 400, seed: 66, mul: 1.0 },
    { z: -800, h: 38, cell: 300, seed: 83, mul: 1.0 },
  ],
}

const CUT_VERT = /* glsl */ `varying vec3 vW;
void main(){ vW = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`

const CUT_FRAG = /* glsl */ `varying vec3 vW; uniform vec4 uC; /* высота, шаг, номер, дальность */ uniform float uAz;
float sad(float x, float w, float k){ float a = degrees(atan(x, uC.w)) - uAz; return 1. - k*exp(-a*a/(w*w)); }
void main(){
  float H = uC.x, cw = uC.y, sd = uC.z;
  float y = vW.y + 24., x = vW.x;
  vec3 col; float alpha;
#if V == 2
  float best = -1., pick = -1.; vec4 P = vec4(0.);
  float c0 = floor(x/cw);
  float jag = (tri(x/cw*6.3+sd)-.5)*.030 + (tri(x/cw*17.1+sd*2.)-.5)*.012;
  for(int i=-2;i<=2;i++){
    float c = c0 + float(i);
    float r1 = h21(vec2(c, sd)), r2 = h21(vec2(c, sd+7.)), r3 = h21(vec2(c, sd+13.));
    float px = (c+.5+(r1-.5)*.7)*cw;
    float ph = H*(.50+.50*r2*r2+.10*r1)*sad(px, 13., .60);
    float v = ph - y + jag*ph;
    float wr = x < px ? .80+.5*r3 : .78+.5*r1;
    float ins = v*wr - abs(x-px);
    best = max(best, ins);
    if(ins > 0. && r3 > pick){ pick = r3; P = vec4(px, v, ph, wr); }
  }
  float aa = fwidth(y)*1.1;
  /* край сглаживаем по самой кромке, а не по высоте: склоны без зубцов */
  float ea = clamp(fwidth(best)*.75, aa*.5, aa*4.);
  alpha = smoothstep(-ea, ea, best);
  float v = max(P.y, 0.), dx = x - P.x;
  float side = sign(uSun.x + .0001);
  /* гребень спускается от вершины зигзагом */
  float zig = v*(.34*(tri(v/P.z*2.6+P.x*.013)-.5) + .12*(tri(v/P.z*7.3+P.x*.021)-.5) + .05);
  float e = dx - zig;
  float w = clamp(fwidth(e)*1.2, aa*.5, aa*4.);
  float lit = smoothstep(-w, w, e*side);
  /* отроги: вторая ступень тона */
  float q = abs(e)/(v*P.w+1.);
  float sp = tri(q*2.4 - v/P.z*1.7 + P.x*.03) ;
  float sw = min(fwidth(sp)*1.2, .2);
  float spur = smoothstep(.62-sw, .62+sw, sp);
  vec3 dark = vec3(.085,.105,.185), half_ = vec3(.125,.145,.225), warm = vec3(.40,.27,.23);
  vec3 alb = mix(mix(dark, half_, spur), mix(warm, warm*.66, spur), lit);
  float snowLine = P.z*(.25 + .16*tri(q*3.1+P.x*.05) + .05*tri(q*9.));
  float sa = clamp(fwidth(snowLine - v), aa*.6, aa*4.);
  float sn = smoothstep(-sa, sa, snowLine - v) * step(300., H);
  alb = mix(alb, mix(vec3(.36,.42,.60), vec3(.95,.88,.84), lit), sn);
  col = alb * (uAmb*.95 + uLight*(.10 + .62*lit));
#else
  float t = x/cw + sd;
  float s = vn(vec2(t, sd))*.62 + vn(vec2(t*2.3, sd+4.))*.26 + vn(vec2(t*6.1, sd+9.))*.085 + vn(vec2(t*17., sd))*.022;
  float top = H*(.20 + 1.02*s)*sad(x, 12., .38);
  float aa = fwidth(y)*1.1;
  alpha = smoothstep(-aa, aa, top - y);
  float v = max(top - y, 0.)/H;
  float fold = fbm2(vec2(t*3.2 + v*1.7, v*2.1 + sd));
  /* ближние гряды уже степные, дальние каменные */
  vec3 alb = mix(vec3(.12,.14,.17), vec3(.27,.215,.16), smoothstep(.35,.7,fold));
  alb = mix(alb, mix(vec3(.105,.135,.065), vec3(.31,.24,.10), smoothstep(.3,.75,fold)), 1.-smoothstep(900., 1700., uC.w));
  float rim = exp(-v*26.);
  float s2 = pow(max(dot(normalize(vW-cameraPosition), uSun),0.), 10.);
  col = alb*(uAmb*.8 + uLight*(.12+.34*smoothstep(.4,.7,fold)*uLit)) + uLight*rim*(.05+.30*s2);
#endif
  if(alpha < .004) discard;
  gl_FragColor = vec4(air(col, vW, 1.), alpha);
}`

export function createMountains(kit: MaterialKit) {
  const root = new Group()
  const geos: BufferGeometry[] = []
  const v = kit.variant
  if (v.id !== 2) {
    (v.id === 1 ? RELIEF : RELIEF_FAR).forEach((l) => {
      const g = reliefGeometry(l, v.azimuth, v.id === 1 ? 1 : 3)
      geos.push(g)
      const m = kit.make({
        vertexShader: RELIEF_VERT,
        fragmentShader: RELIEF_FRAG,
        side: DoubleSide,
        uniforms: { uL: { value: [l.h, l.snow, l.seed] } },
      })
      const mesh = new Mesh(g, m)
      mesh.frustumCulled = false
      root.add(mesh)
    })
  }
  if (v.id !== 1) {
    CUTS[v.id].forEach((c) => {
      const w = Math.abs(c.z) * 3.4
      const h = c.h * 1.35 + 60
      const g = new PlaneGeometry(w, h)
      geos.push(g)
      const m = kit.make({
        vertexShader: CUT_VERT,
        fragmentShader: CUT_FRAG,
        transparent: true,
        depthWrite: true,
        uniforms: { uC: { value: [c.h, c.cell, c.seed, -c.z] }, uAz: { value: v.azimuth } },
      })
      const mesh = new Mesh(g, m)
      mesh.position.set(0, h / 2 - 40, c.z)
      mesh.renderOrder = 100 + ((c.z + 4300) / 4300) * 60
      root.add(mesh)
    })
  }
  return { root, dispose: () => geos.forEach((g) => g.dispose()) }
}

/** Насколько слово ушло за гребень: 0 стоит, 1 скрылось. */
export const veil = (p: number) => step(0.114, 0.182, p)
