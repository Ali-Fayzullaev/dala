import { ShaderMaterial, type IUniform, type ShaderMaterialParameters } from 'three'
import type { Shared } from './daylight'
import { COMMON, GROUND_COLOR } from './glsl/common'
import type { Variant } from './variants'

/** Воздух у каждого стиля свой: дальность дымки и высота тумана в метрах. */
const AIR = {
  1: { d: 2700, y: -13, h: 30 },
  2: { d: 3300, y: -12, h: 34 },
  3: { d: 2100, y: -9, h: 20 },
}

export type MaterialKit = ReturnType<typeof createKit>

/** Собирает материалы так, что все видят одно время суток и один GLSL. */
export function createKit(v: Variant, shared: Shared) {
  const a = AIR[v.id]
  const defines = { V: v.id, HAZE_D: a.d.toFixed(1), MIST_Y: a.y.toFixed(1), MIST_H: a.h.toFixed(1) }
  const all: ShaderMaterial[] = []
  return {
    variant: v,
    shared,
    make(o: ShaderMaterialParameters & { vertexShader: string; fragmentShader: string; uniforms?: Record<string, IUniform> }) {
      const m = new ShaderMaterial({
        ...o,
        defines: { ...defines, ...o.defines },
        uniforms: { ...shared, ...o.uniforms },
        vertexShader: COMMON + GROUND_COLOR + o.vertexShader,
        fragmentShader: COMMON + GROUND_COLOR + o.fragmentShader,
      })
      all.push(m)
      return m
    },
    dispose: () => all.forEach((m) => m.dispose()),
  }
}
