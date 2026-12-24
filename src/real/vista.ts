import { BufferAttribute, BufferGeometry, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Vector2, Vector3, type IUniform } from 'three'
import type { Real } from './kit'

/** Небо и горы как функция взгляда: её зовёт и фон, и отражение в воде. */
export const VISTA = /* glsl */ `
uniform sampler2D uA, uS; uniform float uRow; uniform vec2 uTurn; uniform vec3 uDim;
vec4 ridges(vec3 d, vec3 amb, vec3 sun, float lod){
  float az = atan(d.x, -d.z), el = asin(clamp(d.y, -1., 1.));
  /* uTurn: зеркальный хребет и поворот панорамы */
  vec2 uv = vec2((az*uTurn.x + uTurn.y)/2.0944 + .5, (.418879 - el)/.445059);
  if(uv.y < 0.) return vec4(0.);
  /* за краем панорамы хребет продолжается зеркально */
  uv.x = 1. - abs(1. - mod(uv.x, 2.)); uv = clamp(uv, vec2(.001, .0), vec2(.999, .998));
  vec4 a = textureLod(uA, uv, lod); a.a = max(a.a, smoothstep(.013, .003, el));
  vec2 q = vec2(uv.x, clamp(uv.y, .002, .998)/3.);
  float s1 = textureLod(uS, q, lod).r, s2 = textureLod(uS, q + vec2(0., 1./3.), lod).r;
  float dist = 300.*exp(5.2983*textureLod(uS, q + vec2(0., 2./3.), 0.).r);
  float s = mix(s1, s2, uRow); s = s*s*1.1;
  vec3 c = toLin(a.rgb)*amb*.95 + s*sun*vec3(1.,.96,.9)*.9;
  /* дальние хребты тонут в дымке, у подножий она гуще */
  vec3 T = exp(-dist*(vec3(1./38000., 1./32000., 1./25000.) + exp(-max(el, 0.)*46.)*(.4 + .6*uMist)/9000.));
  return vec4(c*T, smoothstep(.05, .95, a.a)*1.)*vec4(vec3(1.), 1.) + vec4(hazeAt(d)*(1. - T)*.84*step(.0001, dot(sun, vec3(1.))), 0.);
}
/* disc: насколько виден сам диск солнца */
vec3 vista(vec3 d, float disc, float lod){
  float az = atan(d.x, -d.z), el = asin(clamp(d.y, -1., 1.));
  float ang = acos(clamp(dot(d, uSun), -1., 1.));
  /* выдержка по солнцу: вдали от него небо плотное */
  vec3 sky = skyFlow(az, el, lod)*mix(uDim.x, uDim.y, exp(-ang*ang*5.5));
  /* диск солнца в натуральную величину, вокруг ореол воздуха */
  sky += uLight*(disc*(220.*(1. - smoothstep(.0042, .0056, ang)) + 5.*exp(-ang*42.)) + uDim.z*exp(-ang*9.));
  vec4 r = ridges(d, uAmb, uLight, lod);
  return mix(sky, r.rgb, r.a);
}
`
/** Ночь: Млечный Путь по карте NASA, горы силуэтом. */
export const DARK = /* glsl */ `
uniform sampler2D uMilky; uniform vec3 uDeep;
vec3 dark(vec3 d, float lod){
  float az = atan(d.x, -d.z) - uSpin, el = asin(clamp(d.y, -1., 1.)), still = mix(.2, 1., uStill);
  vec2 uv = vec2(az/2.61799 + .5, (1.43117 - el)/1.46608);
  vec3 m = textureLod(uMilky, clamp(uv, .002, .998), lod).rgb; m = m*m*mix(vec3(.72,.86,1.12), vec3(1.), smoothstep(.2, .7, m.r));
  /* у горизонта воздух светлее и гасит слабое */
  float low = exp(-max(el, 0.)*5.5);
  vec3 c = (m*m.g*1.7*(1. - .72*low) + m*.15)*uStill + uDeep*(.55 + 1.7*low)*still;
  vec4 r = ridges(d, uDeep*.42*still, vec3(0.), lod);
  return mix(c, r.rgb + uDeep*.55*still*exp(-max(el, 0.)*26.), r.a);
}
`

const FULL = /* glsl */ `varying vec3 vDir;
void main(){ vDir = transpose(mat3(viewMatrix))*vec3(position.x/projectionMatrix[0][0], position.y/projectionMatrix[1][1], -1.); gl_Position = vec4(position.xy, 1., 1.); }`

export type Outlook = { ridge: string; shade: string; row: IUniform<number>; turn: Vector2; dim: IUniform<Vector3> }
export const vistaUniforms = (kit: Real, o: Outlook) => ({ uA: { value: kit.pics[`${o.ridge}-a`]! }, uS: { value: kit.pics[`${o.shade}-s0`]! }, uRow: o.row, uTurn: { value: o.turn }, uDim: o.dim })

function full(kit: Real, body: string, uniforms: Record<string, IUniform>) {
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute([-1, -1, 1, 3, -1, 1, -1, 3, 1], 3))
  const m = kit.make(FULL, body, uniforms, false)
  m.depthWrite = m.depthTest = false
  const mesh = new Mesh(g, m)
  mesh.frustumCulled = false
  mesh.renderOrder = -10
  return mesh
}
export const createVista = (kit: Real, look: Outlook) => full(kit, `varying vec3 vDir; ${VISTA} void main(){ gl_FragColor = vec4(vista(normalize(vDir), 1., 0.), 1.); }`, vistaUniforms(kit, look))
export const createDark = (kit: Real, look: Outlook, deep: IUniform<Vector3>) =>
  full(kit, `varying vec3 vDir; ${VISTA}${DARK} void main(){ gl_FragColor = vec4(dark(normalize(vDir), 0.), 1.); }`, { ...vistaUniforms(kit, look), uMilky: { value: kit.pics.milky! }, uDeep: deep })

/** Весь день одним небом: uNight ведёт его от дневного к звёздному. */
export const createWhole = (kit: Real, look: Outlook, deep: IUniform<Vector3>, night: IUniform<number>) =>
  full(kit, `varying vec3 vDir; uniform float uNight; ${VISTA}${DARK} void main(){ vec3 d = normalize(vDir), c = uNight < .999 ? vista(d, 1., 0.) : vec3(0.); if(uNight > .001) c = mix(c, dark(d, 0.), uNight); gl_FragColor = vec4(c, 1.); }`, { ...vistaUniforms(kit, look), uMilky: { value: kit.pics.milky! }, uDeep: deep, uNight: night })

/** Настоящие звёзды: направление, блеск и цвет из каталога. flip −1 рисует их отражение в воде. */
export async function createStars(kit: Real, data: ArrayBuffer, look: Outlook, flip: 1 | -1) {
  const raw = new Int16Array(data)
  const n = raw.length / 4
  const at = new Float32Array(n * 4)
  const tint = new Uint8Array(n * 4)
  for (let i = 0; i < n; i++) {
    const az = (raw[i * 4]! / 32767) * Math.PI
    const el = (raw[i * 4 + 1]! / 32767) * Math.PI
    at.set([Math.sin(az) * Math.cos(el), Math.sin(el) * flip, -Math.cos(az) * Math.cos(el), raw[i * 4 + 2]! / 32767], i * 4)
    const c = raw[i * 4 + 3]!
    tint.set([((c >> 8) & 15) * 17, ((c >> 4) & 15) * 17, (c & 15) * 17, (i * 97) % 256], i * 4)
  }
  const g = new InstancedBufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3))
  g.setIndex([0, 1, 2, 2, 1, 3])
  g.setAttribute('aAt', new InstancedBufferAttribute(at, 4))
  g.setAttribute('aTint', new InstancedBufferAttribute(tint, 4, true))
  const show = { value: 0 }
  const px = { value: 768 }
  const m = kit.make(
    /* glsl */ `attribute vec4 aAt, aTint; uniform float uShow, uPx; varying vec2 vU; varying vec3 vC; ${VISTA}
    void main(){
      float sc = cos(uSpin), ss = sin(uSpin); vec3 at = vec3(aAt.x*sc - aAt.z*ss, aAt.y, aAt.x*ss + aAt.z*sc);
      vec4 c = projectionMatrix*vec4(mat3(viewMatrix)*at, 1.); float mag = aAt.w, el = abs(aAt.y);
      float tw = 1. - (.12 + .38*exp(-el*5.))*(.5 + .5*sin(uTime*(2.2 + aTint.a*5.) + aTint.a*90.));
      vec3 d = vec3(at.x, el, at.z); float hid = ridges(d, vec3(0.), vec3(0.), 0.).a;
      float size = 1.15 + 1.5*mag*mag;
      vU = position.xy*2.4; vC = mix(vec3(dot(aTint.rgb, vec3(.33))), aTint.rgb, 1.35)*(.16 + 3.4*pow(mag, 2.4))*tw*(1. - exp(-el*9.))*(1. - hid)*uShow;
      c.xy += position.xy*2.4*size/vec2(uPx*projectionMatrix[1][1]/abs(projectionMatrix[0][0]), uPx)*2.*c.w; c.z = c.w*.99999; if(c.w < 0.) c = vec4(2., 2., 2., 1.); gl_Position = c;
    }`,
    /* glsl */ `varying vec2 vU; varying vec3 vC; void main(){ float l = dot(vU, vU); gl_FragColor = vec4(vC*max(exp(-l*1.6) - .004, 0.), 0.); }`,
    { ...vistaUniforms(kit, look), uShow: show, uPx: px },
  )
  m.depthTest = false
  const mesh = new Mesh(g, m)
  mesh.frustumCulled = false
  mesh.renderOrder = -1
  return { mesh, show, px }
}
