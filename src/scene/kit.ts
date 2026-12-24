import { DoubleSide, ShaderMaterial, type IUniform, type ShaderMaterialParameters } from 'three'
import type { Shared } from './daylight'
import { COMMON, GROUND_COLOR } from './glsl/common'

export type MaterialKit = ReturnType<typeof createKit>

/** Собирает материалы так, что все видят одно время суток и один GLSL. */
export function createKit(shared: Shared) {
  const all: ShaderMaterial[] = []
  return {
    shared,
    make(o: ShaderMaterialParameters & { vertexShader: string; fragmentShader: string; uniforms?: Record<string, IUniform> }) {
      const m = new ShaderMaterial({
        // после переворота картинка зеркальна и обход граней меняется, поэтому рисуем обе стороны
        side: DoubleSide,
        ...o,
        uniforms: { ...shared, ...o.uniforms },
        vertexShader: COMMON + GROUND_COLOR + o.vertexShader,
        fragmentShader: COMMON + GROUND_COLOR + o.fragmentShader,
      })
      m.forceSinglePass = true
      all.push(m)
      return m
    },
    dispose: () => all.forEach((m) => m.dispose()),
  }
}
