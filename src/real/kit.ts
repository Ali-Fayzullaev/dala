import { CustomBlending, DoubleSide, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector3, type IUniform, type Texture } from 'three'
import type { Pictures } from './assets'
import { real, type Place } from './glsl'

export type Real = ReturnType<typeof createReal>

/** Общие величины кадра и материалы: у всех одно небо, один ветер и один свет. */
export function createReal(pics: Pictures, place: Place, shade = pics['letters-a']) {
  const REAL = real(place)
  const shared = {
    uTime: { value: 0 },
    uSun: { value: new Vector3(0, 0.1, -1) },
    uAmb: { value: new Vector3() },
    uLight: { value: new Vector3() },
    uLift: { value: 0 },
    uMist: { value: 1 },
    uSky: { value: pics.sky },
    uShade: { value: shade ?? null },
    /** Граница света на земле, метры по z. */
    uFront: { value: 1e4 },
    /** Костёр: место и сила. Светит на всё вокруг. */
    uFireAt: { value: new Vector3() },
    uFireLit: { value: 0 },
    /** Ночное небо: поворот в радианах и яркость. */
    uSpin: { value: 0 },
    uStill: { value: 1 },
  }
  const all: ShaderMaterial[] = []
  return {
    pics: pics as Record<string, Texture>,
    shared,
    /** card: полупрозрачная карточка, цвет уже умножен на прозрачность, глубину не пишет. */
    make(vertexShader: string, fragmentShader: string, uniforms: Record<string, IUniform> = {}, card = true) {
      const m = new ShaderMaterial({
        side: DoubleSide,
        uniforms: { ...shared, ...uniforms },
        vertexShader: REAL + vertexShader,
        // один битый пиксель через свечение погасил бы весь кадр, поэтому цвет зажат
        fragmentShader: REAL + fragmentShader.replace('void main(){', 'void shade(){') + '\nvoid main(){ shade(); gl_FragColor = clamp(gl_FragColor, 0., 2000.); }',
        ...(card && { transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor }),
      })
      m.forceSinglePass = true
      all.push(m)
      return m
    },
    dispose() {
      all.forEach((m) => m.dispose())
    },
  }
}
