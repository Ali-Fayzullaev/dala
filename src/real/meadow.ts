import { InstancedBufferAttribute, InstancedBufferGeometry, Float32BufferAttribute, Mesh, Vector3, type PerspectiveCamera } from 'three'
import { pace } from '@/scene/pace'
import { pointer } from '@/scene/progress'
import type { Real } from './kit'

/** Плитки атласа: место в пикселях, ширина и высота в метрах. */
const TILE = (i: number): [number, number, number, number, number, number] => {
  const [x, y, w] = i < 14 ? [(i % 4) * 512, Math.floor(i / 4) * 512, 512] : i === 14 ? [1024, 1536, 1024] : [i === 15 ? 0 : 1024, 2048, 1024]
  const m = i >= 14 ? 3 : i >= 6 && i <= 9 ? 0.8 : i >= 12 ? 0.8 : 1
  return [x / 2048, y / 2560, w / 2048, 512 / 2560, m, i >= 14 ? 1.5 : m]
}
const STIPA = [0, 1, 2, 3]
const THIN = [4, 5]
const LEAFY = [6, 7, 8]
const DRY = [10, 11]
const LOW = [9, 12, 13]

function random(seed: number) {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}
const hash = (x: number, y: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return s - Math.floor(s)
}
const noise = (x: number, y: number) => {
  const i = Math.floor(x)
  const j = Math.floor(y)
  const u = (x - i) ** 2 * (3 - 2 * (x - i))
  const v = (y - j) ** 2 * (3 - 2 * (y - j))
  const m = (a: number, b: number, k: number) => a + (b - a) * k
  return m(m(hash(i, j), hash(i + 1, j), u), m(hash(i, j + 1), hash(i + 1, j + 1), u), v)
}

/** План луга одной сцены. */
export type Plan = {
  ground: (x: number, z: number) => number
  /** Полоса: от z, до z, кустов на метр, доля широких полос, рост. */
  belts: readonly (readonly [number, number, number, number, number])[]
  /** Полуширина луга на глубине z. */
  half: (z: number) => number
  /** Середина луга по x. */
  mid?: number
  /** Глубины между слоями: слой k рисуется под номером k·10. */
  cuts: readonly number[]
  /** Начиная с этого слоя стебли гнутся плавно. */
  near: number
  /** Юрты: вокруг вытоптано. */
  yurts?: readonly { x: number; z: number }[]
  /** Густая кромка у подножия: x0, x1, z. */
  fringe?: readonly [number, number, number]
  /** Где траве расти нельзя: вода, тропа. */
  bare?: (x: number, z: number) => boolean
  /** Где трава низкая: доля роста. */
  trim?: (x: number, z: number) => number
  /** Доля ковыля: больше порог, меньше ковыля. */
  stipa?: number
  /** Сколько прямого солнца видно не на просвет: выше, когда солнце сбоку или за спиной. */
  face?: number
}
type Tuft = { x: number; z: number; size: number; tile: number; seed: number }

/** Расстановка: ковыль растёт пятнами, между ними типчак, полынь, сухостой, проплешины с камнями. */
async function sow(density: number, plan: Plan) {
  const { half, yurts = [], fringe, bare: closed, trim, stipa = 0.56, mid = 0 } = plan
  const rnd = random(77)
  const out: Tuft[] = []
  const pick = (a: number[]) => a[Math.floor(rnd() * a.length)]!
  const free = (x: number, z: number, r: number) => yurts.every((y) => Math.hypot(x - y.x, (z - y.z) * 1.1) > 3 + r)
  /** Полоса от z0 до z1: шт. на квадратный метр, wide — доля широких полос. */
  const belt = async (z0: number, z1: number, per: number, wide: number, size: number) => {
    const area = (z0 - z1) * (half(z0) + half(z1))
    const n = Math.round(area * per * density)
    for (let i = 0; i < n; i++) {
      if (i % 2000 === 0) await pace()
      const z = z0 + (z1 - z0) * rnd()
      const x = mid + (rnd() * 2 - 1) * half(z1)
      if (Math.abs(x - mid) > half(z)) continue
      const field = noise(x / 6.5 + 3, z / 8) * 0.65 + noise(x / 2.1, z / 2.6) * 0.35
      const cut = trim?.(x, z) ?? 1
      const bare = cut < 1 ? 0 : noise(x / 2.6 + 50, z / 3.4 + 9)
      const seed = rnd()
      if (closed?.(x, z)) continue
      if (!free(x, z, wide && seed < wide ? 1.4 : 0.35)) continue
      let tile: number
      let s = size * (0.72 + 0.55 * rnd())
      if (seed < wide) tile = field > 0.52 ? 15 : 14
      else if (bare > 0.74) {
        if (rnd() < 0.62) continue
        tile = rnd() < 0.34 ? 16 : pick(LOW)
        if (tile === 16) s = 0.3 + 0.45 * rnd()
      } else if (field > stipa) tile = rnd() < 0.7 ? pick(STIPA) : rnd() < 0.5 ? pick(THIN) : pick(LEAFY)
      else {
        const r = rnd()
        tile = r < 0.5 ? pick(LEAFY) : r < 0.70 ? pick(LOW) : r < 0.80 ? pick(DRY) : r < 0.92 ? pick(THIN) : pick(STIPA)
      }
      // у юрт трава вытоптана
      const worn = Math.min(9, ...yurts.map((y) => Math.hypot((x - y.x) / 6.5, (z - y.z - 3) / 7)))
      if (cut < 1) {
        s *= cut
        if (tile > 13 || tile < 4) tile = rnd() < 0.5 ? pick(THIN) : pick(LEAFY)
      }
      if (worn < 1) {
        s *= 0.35 + 0.5 * worn
        if (tile > 13) continue
      }
      out.push({ x, z, size: s, tile, seed: rnd() })
    }
  }
  for (const b of plan.belts) await belt(...b)
  // густая кромка у подножия букв и юрт
  if (fringe) for (let i = 0; i < 700 * density; i++) out.push({ x: fringe[0] + rnd() * (fringe[1] - fringe[0]), z: fringe[2] + 0.5 + rnd() ** 2 * 14, size: 0.9 + 0.7 * rnd(), tile: rnd() < 0.8 ? 15 : 14, seed: rnd() })
  yurts.forEach((y) => {
    for (let i = 0; i < 46; i++) {
      const a = (rnd() - 0.5) * Math.PI * 1.1
      if (Math.abs(a + 0.1) < 0.2) continue
      out.push({ x: y.x + Math.sin(a) * 3.35, z: y.z + Math.cos(a) * 3.5, size: 0.4 + 0.45 * rnd(), tile: rnd() < 0.7 ? pick(LOW) : pick(LEAFY), seed: rnd() })
    }
  })
  return out.sort((a, b) => a.z - b.z)
}

const VERT = /* glsl */ `
attribute vec4 aPos, aRect; attribute vec3 aSize; /* x, z, случай, земля | плитка | ширина, высота, поворот */
uniform float uKeep; uniform vec3 uPtr;
varying vec3 vW; varying vec4 vI; varying vec2 vU; varying vec4 vR; varying float vVis;
void main(){
  float u = position.x, t = position.y; vec2 p = aPos.xy;
  float d = distance(p, cameraPosition.xz);
  if(fract(aPos.z*13.7) > uKeep){ gl_Position = vec4(2., 2., 2., 1.); return; }
  float g = gust(p), r = aPos.z;
  float c = cos(aSize.z), s = sin(aSize.z);
  /* порыв кладёт верхушку дальше, стебель у земли стоит */
  float stone = step(9., aRect.w);
  float bend = t*t*(.10 + .30*g + .035*sin(uTime*(1.6 + r) + r*40. + p.x*.7))*aSize.y*(1. - stone);
  vec3 P = vec3(p.x + (u - .5)*aSize.x*c + bend, aPos.w - .03*aSize.y + t*aSize.y - bend*bend*.42/aSize.y, p.y + (u - .5)*aSize.x*s + bend*.25);
  /* курсор раздвигает траву */
  vec2 away = p - uPtr.xy; float push = uPtr.z*exp(-dot(away, away)/1.7)*t*t*(1. - stone);
  P.xz += normalize(away + .001)*push*.55*aSize.y; P.y -= push*.30*aSize.y;
  vW = P; vU = vec2(u, 1. - t); vR = vec4(aRect.xyz, aRect.w - 10.*stone);
  vI = vec4(t + 2.*stone, g, r, d); /* камни помечены сдвигом: их не гнёт ветер и не темнит трава */ vVis = sunAt(vec3(p.x, aPos.w + .45*aSize.y, p.y));
  gl_Position = projectionMatrix*viewMatrix*vec4(P, 1.);
}`
const FRAG = /* glsl */ `
varying vec3 vW; varying vec4 vI; varying vec2 vU; varying vec4 vR; varying float vVis;
uniform sampler2D uA, uS; uniform float uFace;
void main(){
  float stone = step(1.5, vI.x), t = vI.x - 2.*stone, d = vI.w, r = vI.z;
  /* стебли внутри куста дрожат вразнобой */
  float wob = (vn(vec2(vU.x*9. + r*50., uTime*(1.1 + r) + t*2.)) - .5)*.028*t*t*(1. - stone);
  vec2 q = clamp(vec2(vU.x + wob, vU.y), .012, .988);
  /* глубина резкости: ближняя трава уходит в размытие вместе с краем */
  float coc = max(0., 3.4/max(d, .35) - 1.)*1.5;
  float lod = min(coc, 4.6);
  vec2 uv = vR.xy + q*vR.zw;
  vec4 a = texture2D(uA, uv, lod - .35);
  float lq = max(0., textureQueryLod_(uv) + lod);
  a.a = clamp(a.a*(1. + lq*.20), 0., 1.);
  a.a *= smoothstep(.55, 1.25, d);
  /* корни уходят в землю неровно, без линии среза */
  a.a *= stone + (1. - stone)*smoothstep(.0, .17, t + .10*vn(vec2(vU.x*17. + r*90., r*31.)) - .05 - .45*pow(abs(vU.x*2. - 1.), 3.)*.3);
  if(a.a < .01) discard;
  vec3 A = toLin(a.rgb), S = toLin(texture2D(uS, uv, lod - .35).rgb);
  vec3 tint = mix(vec3(.80,.98,.80), vec3(1.03,.98,.80), fract(r*7.3));
  /* внизу гуще и темнее, солнце пробивает только верх */
  float sky = max(stone*.9, mix(.34, 1., smoothstep(.0, .55, t))), open = max(stone, smoothstep(.10, .60, t + .12*(vI.y - .5)));
  vec3 v = normalize(vW - cameraPosition); float back = pow(max(dot(normalize(v*vec3(1.,.4,1.)), normalize(uSun*vec3(1.,.4,1.))), 0.), 5.);
  /* у камней острый блик на рёбрах: они матовые, в пыли */
  A *= 1. + 1.1*stone; S *= 1. - .84*stone;
  vec3 c = A*tint*uAmb*sky*.72 + S*tint*uLight*open*vVis*(uFace + .95*back)*(.7 + .6*vI.y);
  /* свет костра: в лицо и на просвет */
  if(uFireLit > .001){ vec3 q = normalize(uFireAt - vW); float thru = pow(max(dot(v, q), 0.), 3.); c += (A*tint*(.35 + .65*sky) + S*tint*thru*.9)*fireAt(vW)*(.25 + .75*open); }
  gl_FragColor = vec4(air(c, vW, 1.)*a.a, a.a);
}`

export async function createMeadow(kit: Real, density: number, plan: Plan) {
  const tufts = await sow(density, plan)
  const keep = { value: 1 }
  const ptr = { value: new Vector3() }
  const ray = new Vector3()
  const m = kit.make(
    VERT,
    /* glsl */ `float textureQueryLod_(vec2 uv){ vec2 p = uv*vec2(TEX); vec2 a = dFdx(p), b = dFdy(p); return .5*log2(max(max(dot(a,a), dot(b,b)), 1e-8)); }`.replace('TEX', `${(kit.pics['grass-a']!.image as ImageBitmap).width}., ${(kit.pics['grass-a']!.image as ImageBitmap).height}.`) + FRAG,
    { uA: { value: kit.pics['grass-a']! }, uS: { value: kit.pics['grass-s0']! }, uKeep: keep, uPtr: ptr, uFace: { value: plan.face ?? 0.13 } },
  )
  const cuts = [-Infinity, ...plan.cuts, Infinity]
  const groundAt = plan.ground
  const rnd = random(5)
  const layers = cuts.slice(0, -1).map((from, k) => {
    const mine = tufts.filter((t) => t.z >= from && t.z < cuts[k + 1]!)
    const n = mine.length
    const pos = new Float32Array(n * 4)
    const rect = new Float32Array(n * 4)
    const size = new Float32Array(n * 3)
    mine.forEach((t, i) => {
      const [x, y, w, h, mw, mh] = TILE(t.tile)
      pos.set([t.x, t.z, t.seed, groundAt(t.x, t.z)], i * 4)
      rect.set([x, y, w, h + (t.tile === 16 ? 10 : 0)], i * 4)
      size.set([mw * t.size, mh * t.size, (rnd() - 0.5) * (t.tile > 13 ? 0.25 : 0.9)], i * 3)
    })
    const g = new InstancedBufferGeometry()
    const steps = k >= plan.near ? 5 : 2
    const p: number[] = []
    const ix: number[] = []
    for (let i = 0; i <= steps; i++) p.push(0, i / steps, 0, 1, i / steps, 0)
    for (let i = 0; i < steps; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    g.setAttribute('position', new Float32BufferAttribute(p, 3))
    g.setIndex(ix)
    g.setAttribute('aPos', new InstancedBufferAttribute(pos, 4))
    g.setAttribute('aRect', new InstancedBufferAttribute(rect, 4))
    g.setAttribute('aSize', new InstancedBufferAttribute(size, 3))
    g.instanceCount = n
    const mesh = new Mesh(g, m)
    mesh.frustumCulled = false
    mesh.renderOrder = k * 10
    return { mesh, g, zs: mine.map((t) => t.z), from }
  })
  return {
    layers: layers.map((l) => l.mesh),
    count: tufts.length,
    /** Кусты за спиной не рисуем: они в конце списка. */
    cull(z: number) {
      for (const l of layers) {
        let a = 0
        let b = l.zs.length
        while (a < b) {
          const c = (a + b) >> 1
          if (l.zs[c]! < z - 0.45) a = c + 1
          else b = c
        }
        l.g.instanceCount = a
        l.mesh.visible = a > 0
      }
    },
    /** Точка луга под курсором: короткий шаг вдоль луча. */
    touch(cam: PerspectiveCamera, dt: number) {
      let hit = false
      const v = ptr.value
      if (pointer.on) {
        ray.set(pointer.x, pointer.y, 0.5).unproject(cam).sub(cam.position).normalize()
        for (let d = 0.8; d < 34 && !hit; d *= 1.09) {
          const x = cam.position.x + ray.x * d
          const z = cam.position.z + ray.z * d
          if (cam.position.y + ray.y * d > groundAt(x, z) + 0.45) continue
          hit = true
          const k = v.z < 0.02 ? 1 : 1 - Math.exp(-dt * 7)
          v.x += (x - v.x) * k
          v.y += (z - v.y) * k
        }
      }
      v.z += ((hit ? 1 : 0) - v.z) * (1 - Math.exp(-dt * 3))
    },
    thin: (k: number) => void (keep.value = k),
    dispose: () => layers.forEach((l) => l.g.dispose()),
  }
}
