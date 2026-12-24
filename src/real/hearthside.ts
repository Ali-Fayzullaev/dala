import { BufferAttribute, BufferGeometry, Mesh, PlaneGeometry } from 'three'
import type { Real } from './kit'
import { createMeadow, type Plan } from './meadow'
import { DOZE, FELT, FIRE, HOME, shoreAt, trailAt } from './shore'

const [C, N] = [Math.cos(FELT.turn), Math.sin(FELT.turn)]
/** Точка кошмы в её осях. */
const onFelt = (x: number, z: number): [number, number] => [(x - FELT.x) * C + (z - FELT.z) * N, -(x - FELT.x) * N + (z - FELT.z) * C]
/** Место в осях юрты: вправо от двери и вглубь. */
const fromDoor = (x: number, z: number): [number, number] => {
  const [c, n] = [Math.cos(HOME.turn), Math.sin(HOME.turn)]
  return [(c * (x - HOME.x) - n * (z - HOME.z)) / 1.08, (-n * (x - HOME.x) - c * (z - HOME.z)) / 1.08]
}
/** Редкие пучки уцелели и на самой тропе. */
const stray = (x: number, z: number) => Math.abs((Math.sin(x * 127.1 + z * 311.7) * 43758.5453) % 1)
const CUTS = [DOZE.z + 0.3, FIRE.z - 0.2]
/** Берег между водой, костром и дверью: густая трава, в ней тропа. */
const PLAN: Plan = {
  ground: shoreAt,
  mid: 22,
  half: () => 11,
  belts: [
    [-467.5, -486, 6, 0, 0.62],
    [-467.5, -486, 9, 0, 0.34],
  ],
  cuts: CUTS,
  near: 0,
  stipa: 0.5,
  bare: (x, z) => {
    const [u, v] = fromDoor(x, z)
    const [a, b] = onFelt(x, z)
    return shoreAt(x, z) < 0.07 || v > -1.3 || Math.hypot(u, v) < 3.25 || (Math.abs(u) < 0.82 && v > -4.3) || (trailAt(x, z) < 0.3 && stray(x, z) > 0.3) || Math.hypot(x - FIRE.x, z - FIRE.z) < 1.15 || (Math.abs(a) < 1.65 && Math.abs(b) < 1.15) || z < -478 - (x - 22) * 0.6 - 9
  },
  trim: (x, z) => Math.min(1, 0.26 + 0.7 * trailAt(x, z), 0.35 + 0.5 * Math.max(0, Math.hypot(x - FIRE.x, z - FIRE.z) - 1.15), 0.32 + 0.5 * Math.max(0, Math.hypot(x - DOZE.x, z - DOZE.z - 0.8) - 1.7)),
}

/** Всё у костра ночью: трава, кошма, спящая лошадь. Рисуется поверх юрты, потому что стоит ближе неё. */
export async function createHearthside(kit: Real, phone: boolean) {
  const grass = await createMeadow(kit, phone ? 0.8 : 1, PLAN)
  grass.layers.forEach((m, i) => (m.renderOrder = 510 + i * 10))
  // кошма лежит на земле и повторяет её
  const [nx, nz] = [14, 9]
  const pos = new Float32Array(nx * nz * 3)
  const uv = new Float32Array(nx * nz * 2)
  const ix: number[] = []
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i
      const [a, b] = [(i / (nx - 1) - 0.5) * 2.6, (j / (nz - 1) - 0.5) * 1.6]
      const [x, z] = [FELT.x + a * C - b * N, FELT.z + a * N + b * C]
      pos.set([x, shoreAt(x, z) + 0.035, z], k * 3)
      uv.set([i / (nx - 1), j / (nz - 1)], k * 2)
      if (i < nx - 1 && j < nz - 1) ix.push(k, k + 1, k + nx, k + nx, k + 1, k + nx + 1)
    }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(pos, 3))
  g.setAttribute('uv', new BufferAttribute(uv, 2))
  g.setIndex(ix)
  const felt = new Mesh(
    g,
    kit.make(
      /* glsl */ `varying vec3 vW; varying vec2 vU; void main(){ vW = position; vU = uv; gl_Position = projectionMatrix*viewMatrix*vec4(position, 1.); }`,
      /* glsl */ `varying vec3 vW; varying vec2 vU; uniform sampler2D uT;
      void main(){ vec4 a = texture2D(uT, vU); if(a.a < .01) discard; vec3 c = toLin(a.rgb); float n = .75 + .5*vn(vW.xz*60.); gl_FragColor = vec4(c*(uAmb*.9 + fireOn(vW)*n*.8)*a.a, a.a); }`,
      { uT: { value: kit.pics.felt! } },
    ),
  )
  felt.renderOrder = 507
  const base = shoreAt(DOZE.x, DOZE.z)
  const horse = new Mesh(
    new PlaneGeometry(1, 1),
    kit.make(
      /* glsl */ `varying vec2 vU; varying vec3 vW; void main(){
        vec3 at = vec3(${DOZE.x.toFixed(2)}, ${base.toFixed(3)}, ${DOZE.z.toFixed(2)}), to = cameraPosition - at; to.y = 0.; vec3 r = normalize(vec3(to.z, 0., -to.x));
        /* спит: бок медленно поднимается */
        float breath = 1. + .012*sin(uTime*1.25)*smoothstep(.3, .7, uv.y);
        vU = vec2(uv.x, 1. - uv.y); vW = at + r*position.x*3. + vec3(0., (.62 + position.y*1.5)*breath, 0.); gl_Position = projectionMatrix*viewMatrix*vec4(vW, 1.);
      }`,
      /* glsl */ `varying vec2 vU; varying vec3 vW; uniform sampler2D uA, uS;
      void main(){ vec4 a = texture2D(uA, vU); a.a *= smoothstep(-.10, .05, vW.y - ${base.toFixed(3)} + .06*vn(vW.xz*14.)); if(a.a < .004) discard;
        gl_FragColor = vec4((toLin(a.rgb)*.5*uAmb*.9 + toLin(texture2D(uS, vU).rgb)*fireAt(vW)*1.5)*a.a, a.a); }`,
      { uA: { value: kit.pics['doze-a']! }, uS: { value: kit.pics['doze-s0']! } },
    ),
  )
  horse.renderOrder = 515
  const meshes = [felt, horse, ...grass.layers]
  meshes.forEach((m) => (m.frustumCulled = false))
  horse.layers.enable(1)
  return { meshes, cull: grass.cull, dispose: grass.dispose }
}
