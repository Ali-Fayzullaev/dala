import { step } from './progress'
import type { Terrain } from './variants'

/** Высота земли. Близнец функции ground() из glsl/common.ts, менять только вместе. */
export function groundAt(x: number, z: number, t: Terrain) {
  const roll =
    Math.sin(x * 0.019 + 1.3) * Math.cos(z * 0.016 + 0.4) +
    0.55 * Math.sin(x * 0.037 - z * 0.029 + 0.5) +
    0.25 * Math.sin(x * 0.083 + z * 0.061)
  const m = x - 24 * Math.sin(z * 0.012 + 0.6)
  const side = step(34, 260, Math.abs(m))
  const start = Math.exp(-((z - 2) * (z - 2)) / 1900)
  const crest = Math.exp(-((z + 290) * (z + 290)) / 2600) * (0.78 + 0.22 * Math.sin(x * 0.021 + 2))
  const drop = step(300, 430, -z)
  return t.roll * roll + t.side * side + t.start * start + t.crest * crest - t.drop * drop
}
