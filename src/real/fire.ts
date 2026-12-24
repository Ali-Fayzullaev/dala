import { Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, Vector3, type IUniform } from 'three'
import type { Real } from './kit'

/** Огонь дышит: общая яркость и дрожь света на стенах. */
export const flicker = (t: number) => 0.9 + 0.07 * Math.sin(t * 7.3) + 0.05 * Math.sin(t * 13.1 + 1) + 0.05 * Math.sin(t * 3.1 + 2)

/** Пламя: кадры симуляции по кругу, над ним искры. */
export function createFire(kit: Real, at: Vector3, size: number, power: IUniform<number>, sparks = 46) {
  const flame = kit.make(
    /* glsl */ `uniform vec3 uAt; varying vec2 vU;
    void main(){
      vec3 to = cameraPosition - uAt; to.y = 0.; vec3 r = normalize(vec3(to.z, 0., -to.x));
      vU = vec2(uv.x, 1. - uv.y); vec3 p = uAt + (r*position.x*.66 + vec3(0., (position.y + .5)*1.1, 0.))*${size.toFixed(3)} + normalize(to)*.06;
      gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.);
    }`,
    /* glsl */ `varying vec2 vU; uniform sampler2D uF; uniform float uPower;
    vec3 at(float k){ k = mod(k, 40.); vec3 c = texture2D(uF, (vec2(mod(k, 8.), floor(k/8.)) + clamp(vU, .01, .99))/vec2(8., 5.)).rgb; return c*c*8.; }
    void main(){
      if(uPower < .004) discard;
      float t = uTime*15., k = floor(t);
      vec3 c = mix(at(k), at(k + 1.), t - k)*uPower*vec3(1.,.92,.9);
      gl_FragColor = vec4(c*1.5, 0.);
    }`,
    { uF: { value: kit.pics.fire! }, uAt: { value: at }, uPower: power },
  )
  const card = new Mesh(new PlaneGeometry(1, 1), flame)
  const g = new InstancedBufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3))
  g.setIndex([0, 1, 2, 2, 1, 3])
  g.setAttribute('aS', new InstancedBufferAttribute(new Float32Array(Array.from({ length: sparks }, (_, i) => (i * 0.61803) % 1)), 1))
  g.instanceCount = sparks
  const spark = kit.make(
    /* glsl */ `attribute float aS; uniform vec3 uAt; uniform float uPower; varying float vA; varying vec2 vU;
    void main(){
      float life = 1.4 + 2.2*aS, q = uTime/life + aS*17., k = fract(q), id = floor(q);
      vec3 r = vec3(h21(vec2(id, aS*91.)), h21(vec2(aS*57., id + 3.)), h21(vec2(id*1.7, aS*31. + 5.)));
      vec3 p = uAt + vec3((r.x - .5)*.3, .25 + k*(1.1 + 2.2*r.z), (r.y - .5)*.3)*${size.toFixed(3)};
      p.xz += vec2(sin(k*7. + r.x*20.), cos(k*6. + r.y*20.))*.16*k + vec2(.7, .2)*k*k*r.z;
      vA = (1. - k)*smoothstep(0., .06, k)*uPower*step(.35, r.y); vU = position.xy;
      vec4 c = viewMatrix*vec4(p, 1.); c.xy += position.xy*(.005 + .0009*length(c.xyz)); gl_Position = projectionMatrix*c;
    }`,
    /* glsl */ `varying float vA; varying vec2 vU; void main(){ gl_FragColor = vec4(vec3(5., 1.7, .35)*vA*exp(-dot(vU, vU)*3.2), 0.); }`,
    { uAt: { value: at }, uPower: power },
  )
  const dust = new Mesh(g, spark)
  card.frustumCulled = dust.frustumCulled = false
  return [card, dust] as const
}
