import { BufferAttribute, BufferGeometry, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Vector4 } from 'three'
import type { MaterialKit } from './kit'
import { WATER } from './layout'

/** Капель, облачков пыли и кругов на одну лошадь. */
const DROPS = 90
const PUFFS = 14
const RINGS = 7
const EACH = DROPS + PUFFS + RINGS

// aS: номер лошади, вид (0 капля, 1 облачко, 2 круг), случайное, номер шага
const VERT = /* glsl */ `
attribute vec4 aS; uniform vec4 uH[MAX]; uniform vec2 uGait;
varying vec2 vU; varying float vA, vKind; varying vec3 vW;
void main(){
  vec4 h = uH[int(aS.x + .5)];
  float kind = aS.y, seed = aS.z + aS.x*.37;
  vec3 r = h33(vec3(seed*91.7, aS.w*13.1, seed*17.3));
  float life = kind < .5 ? .62 + .5*r.x : kind < 1.5 ? .8 + .4*r.x : 1.9;
  /* брызги вылетают в такт копытам */
  float beat = uGait.y*.5;
  float t = uTime + aS.w*beat + aS.x*.31;
  float n = ceil(life/beat);
  float age = mod(t, n*beat);
  float born = floor(t/(n*beat));
  r = fract(r + h33(vec3(born*3.7, seed*5.1, aS.x)));
  float k = age/life;
  vec3 p = vec3(h.x - uGait.x*age + (r.y-.5)*1.7, ${WATER.toFixed(2)}, h.y + (r.z-.5)*.62);
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vU = position.xy; vKind = kind; vA = k < 1. ? h.w : 0.;
  if(kind < .5){
    vec3 v = vec3(uGait.x*(.10 + .80*r.x), 1.2 + 4.2*r.z*r.z + 1.2*r.y, (r.y-.5)*3.6);
    p += v*age + vec3(0., -4.9*age*age, 0.);
    vec3 vel = v + vec3(0., -9.8*age, 0.);
    vec2 s = vec2(dot(vel, right), dot(vel, up)); float l = length(s); s = l > .01 ? s/l : vec2(0.,1.);
    float w = (.010 + .024*r.x*r.x)*(1. - .4*k);
    p += (right*s.y - up*s.x)*position.x*w + (right*s.x + up*s.y)*position.y*(w + l*.011);
    if(p.y < ${(WATER - 0.02).toFixed(2)}) vA = 0.;
    vA *= 1. - k*k;
  } else if(kind < 1.5){
    p += vec3(uGait.x*.42*age, .25 + 1.0*age - .5*age*age, (r.y-.5)*age);
    p += (right*position.x*1.25 + up*position.y)*(.24 + .75*k);
    vA *= (1.-k)*smoothstep(0., .15, k)*.62;
  } else {
    float s = .25 + 1.5*k;
    p += vec3(position.x*s*1.25, .012, position.y*s);
    vA *= (1.-k)*(1.-k);
  }
  vW = p;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`

const FRAG = /* glsl */ `
varying vec2 vU; varying float vA, vKind; varying vec3 vW;
void main(){
  if(vA < .004) discard;
  vec3 r = normalize(vW - cameraPosition);
  float l = length(vU), a;
  /* вода светится насквозь, когда солнце за ней */
  float back = pow(max(dot(normalize(r*vec3(1.,.4,1.)), uSun), 0.), 6.)*uDisc;
  vec3 col = uAmb*.8 + uLight*(1.15 + 3.4*back);
  if(vKind < .5) a = smoothstep(1., .35, l);
  else if(vKind < 1.5){ a = smoothstep(1., 0., l)*smoothstep(.25, .75, fbm2(vU*2.2 + vW.xy*.8)); col = mix(col*.5, uMid*1.1, .35); a *= .8; }
  else { a = smoothstep(.60, .82, l)*smoothstep(1., .86, l)*(.4 + .6*vn(vU*5. + vW.xz)); col *= .5; }
  gl_FragColor = vec4(air(col, vW, 1.), a*vA);
}`

/** Брызги из-под копыт. Каждая капля считается от времени, поэтому прокрутка назад ничего не ломает. */
export function createSplash(kit: MaterialKit, horses: number) {
  const quad = new BufferGeometry()
  quad.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3))
  const g = new InstancedBufferGeometry()
  g.setAttribute('position', quad.getAttribute('position'))
  g.setIndex([0, 1, 2, 0, 2, 3])
  const s = new Float32Array(horses * EACH * 4)
  for (let h = 0; h < horses; h++)
    for (let i = 0; i < EACH; i++) {
      const kind = i < DROPS ? 0 : i < DROPS + PUFFS ? 1 : 2
      s.set([h, kind, (i * 0.6180339) % 1, i % 7], (h * EACH + i) * 4)
    }
  g.setAttribute('aS', new InstancedBufferAttribute(s, 4))
  g.instanceCount = horses * EACH
  const at = Array.from({ length: horses }, () => new Vector4())
  const gait = { value: [10, 0.45] }
  const mesh = new Mesh(
    g,
    kit.make({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, defines: { MAX: horses }, uniforms: { uH: { value: at }, uGait: gait } }),
  )
  mesh.frustumCulled = false
  mesh.renderOrder = 260
  mesh.visible = false
  return { mesh, at, gait, dispose: () => g.dispose() }
}
