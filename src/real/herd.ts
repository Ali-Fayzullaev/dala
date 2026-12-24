import { Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh } from 'three'
import type { Real } from './kit'
import { HERD_Z } from './place'

/** Кадр лошади: ширина 3.3 м, лист 8 на 9. */
const W = 3.3
const H = 2.7
/** Табун идёт влево. Путь замкнут за краями кадра. */
const WAY = { from: 44, length: 96 }
/** x вдоль строя, z в глубину, рост, фаза шага, ракурс. */
const HERD = [
  [-27, 1.3, 1, 0.21, 2], [-23, 1.35, 0.96, 0.66, 3], [9.5, -1.3, 1.02, 0.9, 2],
  // три кучки и отставшие: табун не идёт ровным строем
  [0, 0.4, 1, 0.1, 0], [3.9, -0.9, 0.95, 0.55, 1], [6.1, 1, 0.68, 0.83, 0], [9.6, -0.3, 1.03, 0.3, 0], [13.2, 0.9, 0.98, 0.42, 1],
  [25, 0.7, 1, 0.2, 0], [28.6, -0.6, 0.98, 0.7, 1], [32.7, 0.1, 1.05, 0.05, 0], [35, 1.1, 0.66, 0.62, 0],
  [49, -0.8, 1, 0.37, 1], [58, 0.3, 0.98, 0.78, 0], [61.8, -0.5, 1.02, 0.15, 1], [64, 0.8, 0.7, 0.5, 0], [80, 0, 1, 0.33, 0],
] as const

/** Табун против солнца: снятые с модели кадры шага, край светится. И пыль за копытами. */
export function createHerd(kit: Real) {
  const sorted = [...HERD].sort((a, b) => a[1] - b[1])
  const n = sorted.length
  const at = new Float32Array(n * 4)
  const view = new Float32Array(n)
  sorted.forEach(([x, z, k, phase, v], i) => {
    at.set([x, HERD_Z + z, k, phase], i * 4)
    view[i] = v
  })
  const geometry = () => {
    const g = new InstancedBufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0], 3))
    g.setIndex([0, 1, 2, 1, 3, 2])
    g.setAttribute('aAt', new InstancedBufferAttribute(at, 4))
    g.setAttribute('aView', new InstancedBufferAttribute(view, 1))
    g.instanceCount = n
    return g
  }
  // шаг 1.9 м за цикл: копыто в опоре стоит на месте
  const MOVE = /* glsl */ `attribute vec4 aAt; attribute float aView; varying vec3 vW; varying vec2 vU; varying vec3 vF;
    const float CYCLE = 1.16, STRIDE = 1.9;
    float walkX(){ return ${WAY.from.toFixed(1)} - mod(uTime*STRIDE*aAt.z/CYCLE + 23. - aAt.x, ${WAY.length.toFixed(1)}); }`
  const horses = kit.make(
    /* glsl */ `${MOVE}
    void main(){
      /* двое-трое стоят и смотрят в траву, остальные идут */
      float still = step(1.5, aView);
      float x = mix(walkX(), aAt.x, still), f = mix(fract(uTime/CYCLE + aAt.w)*32., 0., still);
      vec3 p = vec3(x + (position.x - .5)*${W}*aAt.z, ground(vec2(x, aAt.y)) + (position.y*${H} - .06)*aAt.z, aAt.y);
      vW = p; vU = vec2(position.x, 1. - position.y); vF = vec3(floor(f), mix(aView*32., 62. + aView, still), aAt.w);
      gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.);
    }`,
    /* glsl */ `varying vec3 vW; varying vec2 vU; varying vec3 vF; uniform sampler2D uA, uS;
    vec2 cell(vec2 u, float k){ return (vec2(mod(k, 8.), floor(k/8.)) + clamp(u, .01, .99))/vec2(8., 9.); }
    void main(){
      float k = floor(vF.x + vF.y + .5);
      vec4 a = texture2D(uA, cell(vU, k)); if(a.a < .01) discard;
      vec3 s = toLin(texture2D(uS, cell(vU, k)).rgb);
      /* шерсть и грива на просвет: тонкая кайма со стороны солнца */
      vec2 t = normalize(vec2(uSun.x - normalize(vW - cameraPosition).x, -.9*uSun.y - .05));
      float rim = a.a*(1. - texture2D(uA, cell(vU + t*.014, k)).a)*mix(.25, 1., vn(vU*11. + vF.z*30.));
      vec3 v = normalize(vW - cameraPosition); float back = pow(max(dot(v, uSun), 0.), 5.);
      vec3 c = toLin(a.rgb)/3.*mix(vec3(.6,.6,.7), vec3(2.6,1.7,1.1), fract(vF.z*5.7))*uAmb*.8 + uLight*(s*.5 + rim*vec3(.62,.44,.26)*.62)*(.15 + .85*back)*smoothstep(-.1, .5, 1. - vU.y);
      gl_FragColor = vec4(air(c, vW, .8)*a.a, a.a);
    }`,
    { uA: { value: kit.pics['horses-a'] }, uS: { value: kit.pics['horses-s0'] } },
  )
  const dust = kit.make(
    /* glsl */ `${MOVE}
    void main(){
      float x = walkX() + 1.6 + step(1.5, aView)*400.;
      vec3 p = vec3(x + (position.x - .32)*8.5, ground(vec2(x, aAt.y)) - .1 + position.y*2.3, aAt.y + .3);
      vW = p; vU = vec2(position.x, position.y); vF = vec3(aAt.xw, aAt.z);
      gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.);
    }`,
    /* glsl */ `varying vec3 vW; varying vec2 vU; varying vec3 vF;
    void main(){
      vec2 q = vec2(vW.x*.55, vW.y*.9 - uTime*.10) + vF.x;
      vec2 u = clamp(vU, 0., 1.); float n = fbm(q + fbm(q*1.7 + uTime*.05)*1.3);
      float rise = .22 + .55*u.x;
      float a = smoothstep(0., .26, u.x)*(1. - u.x)*smoothstep(0., .10, u.y)*exp(-u.y*u.y/(rise*rise)*2.2)*smoothstep(.25, .8, n)*.62;
      vec3 v = normalize(vW - cameraPosition); float back = pow(max(dot(v, uSun), 0.), 14.);
      vec3 c = vec3(.62,.52,.40)*(uAmb*.5 + uLight*(.07 + .75*back)*sunAt(vW));
      gl_FragColor = vec4(c*a, a);
    }`,
  )
  const meshes = [new Mesh(geometry(), horses), new Mesh(geometry(), dust)]
  meshes.forEach((m) => (m.frustumCulled = false))
  return meshes
}
