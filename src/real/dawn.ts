import { Mesh, Scene, type PerspectiveCamera } from 'three'
import { step } from '@/scene/progress'
import { loadPictures } from './assets'
import { createBackdrop, createLand, createLetters, createMist, createSmoke, createYurts } from './backdrop'
import { createHerd, type Horse } from './herd'
import { DAWN_FILES } from './load'
import { createReal } from './kit'
import { createMeadow, type Plan } from './meadow'
import { cameraAt, front, GROUND, groundAt, HERD_Z, LETTERS, lightAt, SHADE, sunDir, sunEl, YURTS } from './place'
import type { Shot } from './shot'

const h = (x: number, dz: number, size: number, coat: number, gait: Horse['gait'], phase: number): Horse => ({ x, z: HERD_Z + dz, size, coat, gait, phase })
const FAR: Horse[] = [
  h(-27, 1.3, 1, 1, 'stand', 0), h(-22.4, 1.35, 0.94, 2, 'stand', 1), h(9.5, -1.3, 1.02, 0, 'stand', 4), h(13.4, -1.1, 0.92, 4, 'stand', 2),
  // три кучки и отставшие: табун не идёт ровным строем
  h(0, 0.4, 1, 0, 'side', 0.1), h(4.1, -0.9, 0.93, 3, 'quarter', 0.55), h(6, 1, 0.62, 2, 'side', 0.83), h(9.9, -0.3, 1.05, 1, 'side', 0.3), h(13.8, 0.9, 0.97, 4, 'quarter', 0.42),
  h(26, 0.7, 1.02, 2, 'side', 0.2), h(29.7, -0.6, 0.95, 0, 'quarter', 0.7), h(34.1, 0.1, 1.08, 1, 'side', 0.05), h(36.2, 1.1, 0.6, 0, 'side', 0.62),
  h(50, -0.8, 1, 0, 'quarter', 0.37), h(59, 0.3, 0.96, 3, 'side', 0.78), h(62.9, -0.5, 1.03, 2, 'side', 0.15), h(65, 0.8, 0.66, 4, 'quarter', 0.5), h(81, 0, 1, 1, 'side', 0.33),
]
/** Двое проходят ближе, между травой: гнедая и серая чуть позади. */
const NEAR_Z = -32
const NEAR: Horse[] = [
  { x: 0, z: NEAR_Z, size: 1.02, coat: 0, gait: 'side', phase: 0.2 },
  { x: 4.4, z: NEAR_Z - 1.5, size: 0.95, coat: 3, gait: 'side', phase: 0.66 },
]

const PLAN: Plan = {
  ground: groundAt,
  belts: [
    [5, -46, 9.5, 0, 0.92],
    [-46, -72, 3, 0.2, 0.98],
    [-72, -110, 1.5, 0.55, 1],
    [-110, -200, 0.8, 0.85, 1.1],
    [-200, -300, 0.2, 1, 1.3],
  ],
  half: (z) => 3 + (6 - z) * 0.8,
  cuts: [LETTERS.z + 0.2, -100, YURTS[1].z, YURTS[0].z, HERD_Z - 1.5, HERD_Z + 1.5, NEAR_Z + 0.6],
  near: 6,
  yurts: YURTS,
  fringe: [LETTERS.x0, LETTERS.x1, LETTERS.z],
}

/** Рассвет: солнце выходит из-за хребта, свет бежит по лугу. */
export async function createDawn(camera: PerspectiveCamera, phone: boolean): Promise<Shot> {
  const pics = await loadPictures(DAWN_FILES, phone, true)
  const kit = createReal(pics, { ground: GROUND, shade: SHADE })
  const scene = new Scene()
  const put = (o: Mesh | undefined, order: number) => {
    if (!o) return
    o.renderOrder = order
    scene.add(o)
  }
  put(createBackdrop(kit), -10)
  put(createLand(kit, groundAt), -5)
  const meadow = await createMeadow(kit, phone ? 0.45 : 1, PLAN)
  scene.add(...meadow.layers)
  const letters = createLetters(kit)
  put(letters.mesh, 5)
  const veil = createMist(kit, -140, 9, 0.3)
  put(veil, 6)
  put(createMist(kit, -98, 3.4, 0.2), 15)
  const yurts = createYurts(kit)
  put(yurts[1], 25)
  put(createSmoke(kit, 1), 26)
  put(yurts[0], 35)
  put(createSmoke(kit, 0), 36)
  put(createMist(kit, -51.8, 2.6, 0.2), 37)
  const far = createHerd(kit, { atlas: 'horses', cols: 8, rows: 7, list: FAR, way: { from: 44, length: 96, shift: 23 }, dust: 0.85 })
  put(far[0], 45)
  put(far[1], 46)
  const near = createHerd(kit, { atlas: 'steed', cols: 5, rows: 5, list: NEAR, way: { from: 30, length: 74, shift: -9 }, dust: 0.6 })
  put(near[0], 65)
  put(near[1], 66)
  scene.updateMatrixWorld(true)

  return {
    scene,
    aim(p, time, dt) {
      const s = kit.shared
      const c = cameraAt(p, time)
      const aspect = camera.aspect
      const tall = Math.min(1, Math.max(0, (1.25 - aspect) / 0.7))
      const yaw = c.yaw - tall * 0.11
      camera.fov = 40 + 16 * tall
      camera.position.set(c.x, c.y, c.z)
      // на узком экране взгляд ближе к солнцу
      camera.rotation.set(c.pitch, -yaw, 0, 'YXZ')
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld(true)
      const away = camera.position.z + 160
      letters.fit(aspect, Math.tan((camera.fov * Math.PI) / 360) * aspect * away, c.x + Math.tan(yaw) * away)
      const l = lightAt(p)
      s.uTime.value = time
      s.uSun.value.set(...sunDir(p))
      s.uAmb.value.set(...l.amb)
      s.uLight.value.set(...l.sun)
      s.uMist.value = l.mist
      s.uFront.value = front(p)
      s.uLift.value = ((sunEl(p) - 5.8) * Math.PI) / 180
      meadow.cull(camera.position.z)
      meadow.touch(camera, dt)
      return { exposure: l.exposure, hush: 1 - step(0.02, 0.07, p), sun: sunDir(p) }
    },
    setLevel: (n) => meadow.thin([1, 0.66, 0.4][n]!),
    dispose() {
      meadow.dispose()
      scene.children.forEach((o) => o instanceof Mesh && o.geometry.dispose())
      kit.dispose()
    },
  }
}
