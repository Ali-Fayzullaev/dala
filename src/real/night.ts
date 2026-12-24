import { Mesh, Scene, Vector3, type PerspectiveCamera } from 'three'
import { CROSS } from '@/scene/progress'
import { loadData, loadPictures } from './assets'
import { createReal } from './kit'
import { DEEP, LAKE_FILES, tallTune, TURN } from './lake'
import { createRig } from './rig'
import type { Shot } from './shot'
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
  [0.892, 23, 1.6, -472.7, 34, 0.5, 50, 0],
]

/** Ночь у озера. */
export async function createNight(camera: PerspectiveCamera, phone: boolean): Promise<Shot> {
  const [pics, data] = await Promise.all([loadPictures(LAKE_FILES, phone), loadData('stars.bin')])
  const kit = createReal({ ...pics, sky: pics['sky-sun'] }, { ground: 'float ground(vec2 q){ return 0.; }', shade: 'float sunAt(vec3 p){ return 1.; }' })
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
  const rig = createRig(KEYS, { mirror: true, still: (p) => Math.min(1, Math.abs(p - CROSS) / 0.03) })
  scene.updateMatrixWorld(true)
  return {
    scene,
    aim(p, time) {
      rig(camera, p, time, tallTune(camera, p))
      kit.shared.uTime.value = time
      kit.shared.uMist.value = 0.5
      water.calm.value = Math.min(1, Math.max(0, (p - CROSS) / 0.05))
      return { exposure: 2.6 }
    },
    before: (gl) => water.reflect(gl, scene, camera),
    resize(w, h) {
      water.resize(w, h)
      stars.px.value = h
    },
    dispose() {
      water.dispose()
      scene.children.forEach((o) => o instanceof Mesh && o.geometry.dispose())
      kit.dispose()
    },
  }
}
