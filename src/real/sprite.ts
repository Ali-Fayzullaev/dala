import { Mesh, PlaneGeometry, Vector2, Vector3, Vector4 } from 'three'
import type { Real } from './kit'

type Options = {
  atlas: string
  cols: number
  rows: number
  /** Размер кадра в метрах. */
  w: number
  h: number
  /** Умножение яркости при упаковке. */
  gain: number
  /** Стоит вертикально и поворачивается только вокруг своей оси. Иначе смотрит прямо в камеру. */
  upright?: boolean
  /** Доля неба и солнца. */
  amb?: number
  sun?: number
  /** Сила просвета по краю шерсти. */
  rim?: number
}

/** Один зверь на карточке: кадры листаются, соседние смешаны, на скорости кадр смазан. */
export function createSprite(kit: Real, o: Options) {
  const at = { value: new Vector3() }
  /** Кадр, следующий кадр, доля перехода, прозрачность. */
  const cell = { value: new Vector4(0, 0, 0, 1) }
  const blur = { value: new Vector2() }
  const size = { value: 1 }
  const f = (v: number) => v.toFixed(4)
  const m = kit.make(
    /* glsl */ `uniform vec3 uAt; uniform float uSize; varying vec3 vW; varying vec2 vU;
    void main(){
      mat3 back = transpose(mat3(viewMatrix)); vec3 r = back[0], u = back[1];
      ${o.upright ? 'r = normalize(vec3(cameraPosition.z - uAt.z, 0., uAt.x - cameraPosition.x)); u = vec3(0., 1., 0.);' : ''}
      vW = uAt + (r*position.x*${f(o.w)} + u*position.y*${f(o.h)})*uSize; vU = vec2(uv.x, 1. - uv.y);
      gl_Position = projectionMatrix*viewMatrix*vec4(vW, 1.);
    }`,
    /* glsl */ `varying vec3 vW; varying vec2 vU; uniform vec3 uAt; uniform vec4 uCell; uniform vec2 uBlur; uniform sampler2D uA, uS;
    vec2 cell(vec2 u, float k){ return (vec2(mod(k, ${f(o.cols)}), floor(k/${f(o.cols)})) + clamp(u, .006, .994))/vec2(${f(o.cols)}, ${f(o.rows)}); }
    void both(vec2 u, float k, inout vec4 A, inout vec3 S, float w){ vec4 a = texture2D(uA, cell(u, k)); A += vec4(toLin(a.rgb)*a.a, a.a)*w; S += toLin(texture2D(uS, cell(u, k)).rgb)*a.a*w; }
    void main(){
      vec4 A = vec4(0.); vec3 S = vec3(0.);
      float n = dot(uBlur, uBlur) > 1e-6 ? 6. : 1.;
      for(float i=0.;i<n;i++){ vec2 u = vU + uBlur*((i + .5)/n - .5); both(u, uCell.x, A, S, (1. - uCell.z)/n); if(uCell.z > .001) both(u, uCell.y, A, S, uCell.z/n); }
      if(A.a < .004) discard;
      vec3 v = normalize(vW - cameraPosition); float back = pow(max(dot(v, uSun), 0.), 4.);
      vec2 t = normalize(vec2(uSun.x - v.x, -.9*uSun.y - .05));
      float rim = A.a*(1. - texture2D(uA, cell(vU + t*.010, uCell.x)).a);
      vec3 c = A.rgb/${f(o.gain)}*uAmb*${f(o.amb ?? 0.9)} + uLight*sunAt(uAt)*(S/${f(o.gain)}*${f(o.sun ?? 1)} + rim*vec3(.60,.46,.30)*${f(o.rim ?? 0)}*(.25 + back));
      gl_FragColor = vec4(air(c/A.a, vW, 1.)*A.a, A.a)*uCell.w;
    }`,
    { uA: { value: kit.pics[`${o.atlas}-a`]! }, uS: { value: kit.pics[`${o.atlas}-s0`]! }, uAt: at, uCell: cell, uBlur: blur, uSize: size },
  )
  const mesh = new Mesh(new PlaneGeometry(1, 1), m)
  mesh.frustumCulled = false
  return { mesh, at: at.value, cell: cell.value, blur: blur.value, size }
}
