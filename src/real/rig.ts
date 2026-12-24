import { MathUtils, type PerspectiveCamera } from 'three'
import { curve } from '@/scene/progress'

/** Ключ камеры: p, x, высота, z, поворот вправо, наклон вверх, угол обзора, крен. Градусы и метры. */
export type Key = readonly number[]
const { degToRad } = MathUtils

/** Камера идёт по ключам, в руке оператора. mirror: мир за водой зеркален. */
export function createRig(keys: readonly Key[], o: { mirror?: boolean; floor?: (x: number, z: number) => number; still?: (p: number) => number } = {}) {
  const cols = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => keys.map((k) => k[i] ?? 0))
  const at = (i: number, p: number) => curve(cols[0]!, cols[i]!, p)
  /** tune правит наклон и угол обзора для узкого экрана. */
  return (cam: PerspectiveCamera, p: number, time: number, tune: (tilt: number, fov: number) => [number, number] = (a, b) => [a, b]) => {
    const hand = (a: number, b: number) => (Math.sin(time * a) * 0.6 + Math.sin(time * b + 1.7) * 0.4) * (o.still?.(p) ?? 1)
    const x = at(1, p)
    const z = at(3, p)
    const [tilt, fov] = tune(at(5, p), at(6, p))
    cam.position.set(x + hand(0.31, 0.83) * 0.012, at(2, p) + (o.floor?.(x, z) ?? 0) + hand(0.43, 1.01) * 0.008, z)
    cam.rotation.set(degToRad(tilt + hand(0.37, 0.91) * 0.08), degToRad(-at(4, p) - hand(0.27, 0.71) * 0.1), degToRad(at(7, p)), 'YXZ')
    cam.fov = fov
    cam.updateProjectionMatrix()
    if (o.mirror) {
      cam.projectionMatrix.elements[0]! *= -1
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
    }
    cam.updateMatrixWorld(true)
  }
}
