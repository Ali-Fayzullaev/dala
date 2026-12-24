import { BufferAttribute, BufferGeometry, Float32BufferAttribute, Group, Mesh } from 'three'
import type { MaterialKit } from './kit'
import { SUNRISE, SUNSET } from './layout'
import { pace } from './pace'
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

type Layer = { z: number; h: number; w: number; scale: number; seed: number; snow: number; nx: number; nz: number }

const LAYERS: Layer[] = [
  { z: -3300, h: 1180, w: 4300, scale: 760, seed: 3, snow: 0.3, nx: 620, nz: 130 },
  { z: -2050, h: 470, w: 2900, scale: 560, seed: 21, snow: 0.8, nx: 420, nz: 64 },
  { z: -1300, h: 215, w: 2000, scale: 380, seed: 47, snow: 9, nx: 380, nz: 56 },
  { z: -860, h: 92, w: 1400, scale: 270, seed: 71, snow: 9, nx: 380, nz: 56 },
]

const degrees = (x: number, z: number) => (Math.atan2(x, -z) * 180) / Math.PI
/** Седловины под восходом и закатом: каждая видна со своей точки пути. */
const saddle = (x: number, z: number) => {
  const a = degrees(x, z) - SUNRISE
  const b = degrees(x - 2, z + 410) - SUNSET
  return (1 - 0.66 * Math.exp(-(a * a) / 121)) * (1 - 0.6 * Math.exp(-(b * b) / 80))
}

/** Вершины главной гряды: азимут, ширина в градусах, высота. */
const SUMMITS: [number, number, number][] = [
  [19, 13, 1.12],
  [38, 13, 0.8],
  [2, 8, 0.52],
  [-30, 13, 0.84],
  [-50, 13, 0.7],
  [58, 12, 0.6],
]
const massif = (x: number, z: number) => {
  const a = degrees(x, z)
  return SUMMITS.reduce((m, [c, w, h]) => Math.max(m, h * Math.exp(-Math.pow(Math.abs(a - c) / w, 1.1))), 0.28)
}

async function reliefGeometry(l: Layer) {
  const { nx, nz } = l
  const main = l.h > 1000
  const depth = l.h * 2.9
  const pos = new Float32Array((nx + 1) * (nz + 1) * 3)
  const index = new Uint32Array(nx * nz * 6)
  let k = 0
  let q = 0
  for (let j = 0; j <= nz; j++) {
    await pace()
    const v = j / nz
    const env = Math.pow(Math.sin(Math.PI * v * 0.8), 1.25)
    for (let i = 0; i <= nx; i++) {
      const x = (i / nx - 0.5) * 2 * l.w
      const z = l.z + (0.62 - v) * depth
      const wx = x / l.scale + l.seed
      const wz = z / l.scale + l.seed * 1.7
      const wob = noise(wx * 1.7, wz * 1.7) * 0.5
      const big = main ? massif(x, l.z) * 0.84 : 0.3 + 0.85 * noise(x / (l.scale * 1.9) + l.seed * 3, 3.3)
      const r = ridged(wx + wob, wz * 0.8 + wob, 6)
      pos[k++] = x
      pos[k++] = -26 + l.h * env * (main ? 0 : 0.14) + l.h * env * saddle(x, l.z) * (main ? big * (0.4 + r * 1.05) : big * 0.42 + r * 0.8)
      pos[k++] = z
      if (i < nx && j < nz) {
        const a = j * (nx + 1) + i
        index.set([a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1], q)
        q += 6
      }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setIndex(new BufferAttribute(index, 1))
  g.computeVertexNormals()
  return g
}

const VERT = /* glsl */ `varying vec3 vW; varying vec3 vN;
void main(){ vW = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`

const FRAG = /* glsl */ `varying vec3 vW; varying vec3 vN; uniform vec3 uL; /* высота, снег, номер */
void main(){
  vec3 n = normalize(vN);
  float h = (vW.y + 26.) / uL.x;
  float a = fbm(vW.xy*vec2(.9,1.6)/uL.x*7. + uL.z);
  float b = fbm2(vW.xz/uL.x*16.);
  float c = fbm(vW.xy*vec2(1.,.45)/uL.x*22. + uL.z);
  /* мелкие рёбра породы, вытянутые вниз по склону */
  n = normalize(n + vec3((b-.5)*.34 + (c-.5)*.62, 0., (a-.5)*.36));
  vec3 rock = mix(vec3(.122,.130,.180), vec3(.275,.215,.170), smoothstep(.3,.7,a*.6+c*.4));
  /* внизу степная трава, в складках тёмные ельники */
  vec3 grass = mix(vec3(.100,.140,.058), vec3(.285,.235,.100), smoothstep(.38,.62,b*.6 + a*.4));
  float wood = smoothstep(.54,.60, fbm2(vW.xz/uL.x*vec2(9.,5.) + uL.z)) * smoothstep(.62,.40,h) * smoothstep(.02,.10,h);
  grass = mix(grass, vec3(.030,.058,.052), wood*.85);
  vec3 alb = mix(grass, rock, smoothstep(.20,.46, h + (a-.5)*.34 + (1.-n.y)*.30));
  /* снег лежит на пологом, на крутом его режут рёбра породы: частые, вниз по склону */
  vec3 ng = normalize(vN);
  float steep = 1. - smoothstep(.30, .72, ng.y);
  vec2 rq = vec2((vW.x + vW.z*.45)/uL.x*17. + (a-.5)*1.2, vW.y/uL.x*6.5 + uL.z);
  float rib = 1. - abs(fbm(rq)*2. - 1.), fine = 1. - abs(vn(rq*vec2(3.3, 2.6) + 9.)*2. - 1.);
  float cut = rib*.72 + fine*.28;
  float sk = h + (n.y-.55)*.62 + (a-.5)*.16 - smoothstep(.52, .86, cut)*(.16 + .62*steep) + .10 - uL.y;
  float sw = clamp(fwidth(sk), .012, .05);
  float snow = smoothstep(-sw, sw, sk);
  alb = mix(alb, vec3(.63,.67,.76), snow);
  /* свет ложится плоскостями: две ступени с узким, но гладким переходом */
  float d = dot(n, uSun)*.5 + .5 - snow*(cut-.52)*.45;
  float w = clamp(fwidth(d), .030, .08);
  float k = smoothstep(.50-w, .50+w, d)*.5 + smoothstep(.66-w, .66+w, d)*.5;
  /* складки на самом снегу: без них склон — одна белая заливка */
  k *= 1. - snow*.42*smoothstep(.34, .60, cut);
  float cl = mix(.34, 1., cloudShade(vW.xz*.16 + uL.z*9.));
  vec3 col = alb * (uAmb*(.62+.38*n.y) + uLight*k*cl*mix(.62, 1., uLit));
  /* снег против солнца светится по краю */
  col += uLight*snow*k*.10*uGlow;
  gl_FragColor = vec4(air(col, vW, .72), 1.);
}`

export async function createMountains(kit: MaterialKit) {
  const root = new Group()
  const geos: BufferGeometry[] = []
  for (const l of LAYERS) {
    const g = await reliefGeometry(l)
    const mesh = new Mesh(g, kit.make({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uL: { value: [l.h, l.snow, l.seed] } } }))
    mesh.frustumCulled = false
    // ближние рисуются первыми: дальние пиксели отсекает глубина
    mesh.renderOrder = 10 - l.z / 1000
    root.add(mesh)
    geos.push(g)
  }
  return { root, dispose: () => geos.forEach((g) => g.dispose()) }
}

/** Насколько слово ушло за гребень: 0 стоит, 1 скрылось. */
export const veil = (p: number) => step(0.114, 0.182, p)
