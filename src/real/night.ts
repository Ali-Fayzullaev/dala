import { Mesh, PlaneGeometry, Scene, Vector3, type IUniform, type PerspectiveCamera } from 'three'
import { chosen, CROSS, curve, step } from '@/scene/progress'
import { loadData, loadPictures } from './assets'
import { createCamp } from './camp'
import { createFire, flicker } from './fire'
import { createHearthside } from './hearthside'
import { createHome } from './home'
import { createReal, type Real } from './kit'
import { DEEP, LAKE_FILES, tallTune, TURN } from './lake'
import { createRig } from './rig'
import type { Shot } from './shot'
import { FIRE, SHORE, shoreAt } from './shore'
import { createTiger, fireLit } from './tiger'
import { createDark, createStars, vistaUniforms } from './vista'
import { createWater } from './water'

/** Та сторона воды: мир перевёрнут и зеркален, поэтому крен начинается с 180. */
const KEYS = [
  [CROSS, 3, 0.14, -424, 8, 29, 46, 180],
  [0.668, 3, 0.9, -429, 8, 25, 47, 165],
  [0.7, 4, 1.7, -436, 8, 14, 48, 12],
  [0.715, 5, 1.8, -438, 7, 14, 48, 0],
  [0.735, 5.5, 1.8, -440, 5, 19, 48, 0],
  [0.79, 7, 1.8, -445, 9, 20, 48, 0],
  [0.815, 9, 1.8, -449, 17, 12, 47, 0],
  [0.84, 12, 1.8, -456, 22, 1.5, 46, 0],
  [0.866, 17, 1.7, -465, 25, 0, 46, 0],
  [0.892, 22.7, 1.62, -473.6, 35, 0.5, 50, 0],
  [0.912, 25.4, 1.45, -476.7, 35.5, 1, 56, 0],
  [0.934, 27.4, 1.12, -479.72, 35.5, 9, 65, 0],
  [1, 27.47, 1.09, -479.86, 35.5, 11, 66, 0],
]

/** Поворот неба за ночь. */
const skySpin = (p: number) => (30 * Math.PI * step(CROSS + 0.005, 0.715, p)) / 180

/** Очажные камни и поленья: свет неба и свет огня сняты отдельно. */
function createPit(kit: Real, floor: number, fire: IUniform<number>) {
  const m = kit.make(
    /* glsl */ `varying vec2 vU; void main(){
      vec3 at = vec3(${FIRE.x.toFixed(2)}, ${floor.toFixed(3)}, ${FIRE.z.toFixed(2)}), to = cameraPosition - at; to.y = 0.; vec3 r = normalize(vec3(to.z, 0., -to.x));
      vU = vec2(uv.x, 1. - uv.y); gl_Position = projectionMatrix*viewMatrix*vec4(at + r*position.x*3.2 + vec3(0., .225 + position.y*1.05, 0.), 1.);
    }`,
    /* glsl */ `varying vec2 vU; uniform sampler2D uA, uS; uniform float uFire;
    void main(){ vec4 a = texture2D(uA, vU); if(a.a < .004) discard;
      gl_FragColor = vec4((toLin(a.rgb)*uAmb + toLin(texture2D(uS, vU).rgb)*3.*vec3(1.,.50,.19)*uFire*2.6)*a.a, a.a); }`,
    { uA: { value: kit.pics['pit-a']! }, uS: { value: kit.pics['pit-s0']! }, uFire: fire },
  )
  const mesh = new Mesh(new PlaneGeometry(1, 1), m)
  mesh.frustumCulled = false
  return mesh
}

/** Ночь у озера. */
export async function createNight(camera: PerspectiveCamera, phone: boolean): Promise<Shot> {
  const [pics, data, depth] = await Promise.all([
    loadPictures({ ...LAKE_FILES, fire: 0.06, 'pit-a': 0.01, 'pit-s0': 0.01, 'room-f': 0.4, 'room-a': 0.06, 'room-g': 0.03, 'home-a': 0.12, 'home-f': 0.03, 'door-a': 0.2, 'door-f': 0.08, 'sill-a': 0.08, 'sill-f': 0.2, felt: 0.1, 'doze-a': 0.05, 'doze-s0': 0.02 }, phone),
    loadData('stars.bin'),
    loadData('room.bin'),
  ])
  const kit = createReal({ ...pics, sky: pics['sky-sun'] }, { ground: SHORE, shade: 'float sunAt(vec3 p){ return 1.; }' })
  const scene = new Scene()
  const look = { ridge: 'mnt', shade: 'mnt', row: { value: 0 }, turn: TURN, dim: { value: new Vector3(1, 1, 0) } }
  const deep = { value: DEEP }
  scene.add(createDark(kit, look, deep))
  const water = createWater(kit, vistaUniforms(kit, look), deep)
  water.night.value = 1
  scene.add(water.mesh)
  const stars = await createStars(kit, data, look, 1)
  stars.show.value = 1
  scene.add(stars.mesh)
  const camp = await createCamp(kit, phone, false)
  scene.add(...camp.meshes)
  const home = createHome(kit, depth)
  scene.add(...home.meshes)
  const side = await createHearthside(kit, phone)
  scene.add(...side.meshes)
  const tiger = await createTiger(kit)
  scene.add(tiger.root)
  const floor = shoreAt(FIRE.x, FIRE.z)
  const pit = createPit(kit, floor, camp.fire)
  const blaze = { value: 0 }
  const fire = createFire(kit, new Vector3(FIRE.x, floor + 0.08, FIRE.z), 1.35, blaze)
  ;[pit, ...fire].forEach((m, i) => {
    // между дальней и ближней травой берега
    m.renderOrder = 524 + i
    m.layers.enable(1)
    scene.add(m)
  })
  kit.shared.uFireAt.value.set(FIRE.x, floor + 0.5, FIRE.z)
  let height = 768
  const rig = createRig(KEYS, { mirror: true, floor: (x, z) => (z < -462 ? shoreAt(x, z) * 0.5 : 0), still: (p) => Math.min(1, Math.abs(p - CROSS) / 0.03) })
  scene.updateMatrixWorld(true)
  return {
    scene,
    aim(p, time) {
      const tune = tallTune(camera, p)
      // узкий экран: на тропе взгляд выше, чтобы под ногами не было пустой земли; войдя, видим шанырак, потом взгляд опускается к огню над формой
      const down = camera.aspect < 1 ? 29 * step(0.922, 0.955, p) - 9 * step(0.862, 0.885, p) * (1 - step(0.9, 0.922, p)) : 0
      rig(camera, p, time, (tilt, fov) => {
        const [t, f] = tune(tilt, fov)
        return [t - down, f]
      })
      kit.shared.uTime.value = time
      kit.shared.uMist.value = 0
      kit.shared.uLight.value.set(0, 0, 0)
      kit.shared.uAmb.value.set(0.03, 0.047, 0.09)
      // небо поворачивается, пока мир переворачивается: Млечный Путь уходит от тигра и гаснет, у костра возвращается
      kit.shared.uSpin.value = skySpin(p)
      const hush = step(0.69, 0.73, p) * (1 - step(0.85, 0.89, p))
      kit.shared.uStill.value = 1 - 0.92 * hush - 0.35 * step(0.85, 0.89, p)
      const lit = fireLit(p)
      kit.shared.uFireLit.value = lit * flicker(time) * 11
      blaze.value = lit * flicker(time)
      camp.fire.value = lit * flicker(time) * 0.6
      camp.update(chosen.i, 0.12)
      home.update(p, time, lit)
      tiger.update(p, time, height, floor, camera.aspect)
      // у огня глаз привыкает к свету
      stars.show.value = 1 - 0.3 * hush - 0.5 * step(0.87, 0.92, p)
      side.cull(camera.position.z)
      water.calm.value = Math.min(1, Math.max(0, (p - CROSS) / 0.05))
      return { exposure: curve([CROSS, 0.84, 0.9, 1], [2.6, 2.3, 1.9, 1.7], p), panel: step(0.925, 0.95, p), foot: camera.aspect < 1 ? 0.7 * step(0.73, 0.755, p) * (1 - step(0.805, 0.825, p)) : 0 }
    },
    before: (gl) => water.reflect(gl, scene, camera),
    resize(w, h) {
      water.resize(w, h)
      stars.px.value = h
      height = h
    },
    dispose() {
      water.dispose()
      camp.dispose()
      side.dispose()
      tiger.dispose()
      scene.children.forEach((o) => o instanceof Mesh && o.geometry.dispose())
      kit.dispose()
    },
  }
}
