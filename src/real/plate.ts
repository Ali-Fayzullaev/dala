import { Mesh, PlaneGeometry, Vector3, Vector4 } from 'three'
import type { Real } from './kit'

type Options = {
  /** Картинка со сведённым светом: цвет готовый, тень на земле уже в прозрачности. */
  pic: string
  cols?: number
  rows?: number
  w: number
  h: number
  /** На сколько делили яркость при упаковке. */
  gain: number
  /** Середина карточки. */
  at: readonly [number, number, number]
  /** Постоянный кадр. */
  k?: number
  size?: number
}

/** Карточка со сведённым светом: юрта, сборка, стоящий скот. */
export function createPlate(kit: Real, o: Options) {
  const { cols = 1, rows = 1, size = 1 } = o
  const f = (v: number) => v.toFixed(4)
  const cell = { value: new Vector4(o.k ?? 0, 0, 0, 1) }
  const tint = { value: new Vector3(1, 1, 1) }
  const m = kit.make(
    /* glsl */ `varying vec3 vW; varying vec2 vU; void main(){ vU = vec2(uv.x, 1. - uv.y); vec4 w = modelMatrix*vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    /* glsl */ `varying vec3 vW; varying vec2 vU; uniform sampler2D uA; uniform vec4 uCell; uniform vec3 uTint;
    vec4 at(float k){ vec2 g = vec2(${f(cols)}, ${f(rows)}); vec4 a = texture2D(uA, (vec2(mod(k, g.x), floor(k/g.x)) + clamp(vU, .003, .997))/g); return vec4(toLin(a.rgb)*a.a, a.a); }
    void main(){
      vec4 a = at(uCell.x); if(uCell.z > .001) a = mix(a, at(uCell.y), uCell.z);
      if(a.a < .004) discard;
      gl_FragColor = vec4(air(a.rgb*${f(o.gain)}*uTint/a.a, vW, 1.)*a.a, a.a)*uCell.w;
    }`,
    { uA: { value: kit.pics[o.pic]! }, uCell: cell, uTint: tint },
  )
  const mesh = new Mesh(new PlaneGeometry(1, 1), m)
  mesh.scale.set(o.w * size, o.h * size, 1)
  mesh.position.set(...o.at)
  mesh.frustumCulled = false
  return { mesh, cell: cell.value, tint: tint.value }
}
