import { BufferAttribute, Group, InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, Mesh, Vector3 } from 'three'
import { clamp01, curve, lerp, step } from '@/scene/progress'
import type { Real } from './kit'
import { FIRE } from './shore'

/** Точка, от которой посчитан путь по небу: здесь стоит камера ночью. */
const EYE = new Vector3(7.5, 1.8, -446)
const RAD = Math.PI / 180

/** Скелет на шейдере: ноги, хвост, спина. q — доли габарита модели. */
const RIG = /* glsl */ `
uniform mat4 uTiger; uniform vec4 uPose; /* фаза шага, прыжок, сборка, распад */
uniform vec4 uLegs; /* в прыжке: мах и сгиб передних, мах и сгиб задних */
vec3 rig(vec3 q, out float crease){
  vec3 p = vec3((q.x-.5)*.196, q.y*.535, q.z);
  float s = q.x > .5 ? 1. : -1., leap = uPose.y;
  float front = smoothstep(.57, .61, q.z)*(1.-smoothstep(.74, .78, q.z)), hind = smoothstep(.125, .15, q.z)*(1.-smoothstep(.33, .37, q.z));
  float w = smoothstep(.52, .36, q.y)*(front + hind);
  crease = w*(1.-w)*4.;
  if(w > 0.){
    vec2 hip = front > .5 ? vec2(.255, .675) : vec2(.275, .25);
    float ph = uPose.x + (front > .5 ? 1.57 : 0.) + (s > 0. ? 3.14 : 0.);
    float swing = sin(ph)*.36*(1.-leap) + leap*((front > .5 ? uLegs.x : uLegs.z) + s*.13);
    float knee = max(0., cos(ph))*.62*(1.-leap) + leap*(front > .5 ? uLegs.y : uLegs.w);
    vec2 bend = front > .5 ? vec2(.135, .672) : vec2(.125, .195);
    float kw = smoothstep(.29, .19, q.y);
    /* на лету носки вытянуты по ходу лапы */
    vec2 ank = front > .5 ? vec2(.035, .665) : vec2(.035, .215);
    vec2 r = p.yz - ank; float a = leap*(front > .5 ? .5 : 1.)*smoothstep(.10, .05, q.y); p.yz = mat2(cos(a), sin(a), -sin(a), cos(a))*r + ank;
    r = p.yz - bend; a = knee*kw; r = mat2(cos(a), sin(a), -sin(a), cos(a))*r; p.yz = mix(p.yz, r + bend, kw);
    r = p.yz - hip; a = -swing; r = mat2(cos(a), sin(a), -sin(a), cos(a))*r*(1. + .16*leap); p.yz = mix(p.yz, r + hip + vec2(.02, .05)*leap*front, w);
  }
  float tail = smoothstep(.15, .04, q.z + max(0., q.y - .6)*.4);
  p.x += sin(uPose.x*.5 + q.y*4.)*.05*tail;
  p.yz += vec2(.30, -.13)*tail*leap;
  /* спина прогибается, голова кивает в такт шагам */
  p.y += sin(uPose.x*2. + q.z*3.)*.006 + sin(q.z*3.14)*.035*leap;
  p.y += sin(uPose.x*2.)*.010*smoothstep(.76, .95, q.z);
  /* в полёте тело вытягивается, голова поднята над лапами */
  p.y += .055*smoothstep(.70, .95, q.z)*leap;
  p.z += (q.z - .5)*.12*leap;
  return p;
}
`

const STAR_VERT = /* glsl */ `${RIG}
vec3 h33(vec3 p){ p = fract(p*vec3(.1031,.1030,.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx)*p.zyx); }
attribute vec4 aP; uniform vec4 uTo; uniform float uFar;
varying vec2 vU; varying vec3 vC;
void main(){
  vec3 q = aP.xyz, r = h33(q*vec3(731.3, 517.7, 293.1) + 1.7), r2 = h33(q.zxy*911.7 + 3.1);
  float crease; vec3 at = (uTiger*vec4(rig(q, crease), 1.)).xyz;
  /* сборка: звёзды слетаются со своих мест на небе */
  float e = clamp(uPose.z*1.7 - r.x*.55 - (1.-q.z)*.15, 0., 1.); e = 1. - pow(1. - e, 3.);
  vec3 home = normalize(at - cameraPosition);
  vec3 from = normalize(home + (r2 - .5)*vec3(1.5, .95, .6) + vec3(0., .10, 0.));
  float dist = length(at - cameraPosition);
  vec3 sky = cameraPosition + from*dist;
  vec3 mid = mix(sky, at, e) + cross(home, vec3(0.,1.,0.))*sin(e*3.14)*dist*.05*(r.y-.5);
  /* распад: искры закручиваются и падают в костёр */
  float b = clamp(uPose.w*1.5 - r.z*.5, 0., 1.), f = b*b*(3.-2.*b);
  float ang = r.x*6.28 + b*7.; float rad = (1.-f)*(1.2 + 2.6*r.y)*smoothstep(0., .25, b);
  vec3 p = mix(mid, uTo.xyz + vec3(0., .15, 0.), f) + vec3(cos(ang), .5*sin(ang), sin(ang))*rad*.6;
  p += vec3((r2.x-.5)*3.4, 2.6*r2.y*r2.y, (r2.z-.5)*3.)*sin(b*3.14);
  float near_ = mix(.26, 1., smoothstep(-.02, .02, (q.x-.5)*uFar));
  float tw = .70 + .30*sin(uTime*(1.5 + 3.*r.y) + r.x*50.);
  float big = pow(r2.x, 14.);
  float a = near_*tw*(.10 + .62*pow(r.z, 2.2))*(.5 + .8*aP.w)*(1. + 5.*big);
  a *= smoothstep(0., .10, uPose.z*1.3 - r.x*.3)*(.35 + .65*e)*(1. - smoothstep(.86, 1., b));
  /* тело на лету мельче: гасим сгибы и общий свет, чтобы читались полосы и лапы */
  a *= 1. - uPose.y*(1.-b)*(.06 + .40*crease);
  /* голова ярче: по ней узнают зверя */
  a *= 1. + .9*smoothstep(.80, .90, q.z)*(1.-b);
  float hot = clamp(uPose.y*.16 + smoothstep(0., .3, b), 0., 1.);
  vC = mix(mix(vec3(.62,.80,1.35), vec3(1.25,1.02,.74), step(.74, r2.z)), vec3(2.9, 1.05, .26), hot)*a;
  float px = length(p - cameraPosition)*2./(projectionMatrix[1][1]*uTo.w);
  float size = px*(.92 + 1.5*big + .75*hot)*(uTo.w/768.*.25 + .75)*2.0;
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vU = position.xy;
  gl_Position = projectionMatrix * viewMatrix * vec4(p + (right*position.x + up*position.y)*size, 1.);
}`
const STAR_FRAG = /* glsl */ `varying vec2 vU; varying vec3 vC;
void main(){ float l = dot(vU, vU); gl_FragColor = vec4(vC*max(exp(-l*4.5) - .011, 0.)*1.15, 0.); }`

/** Узлы созвездия: x поперёк, y вверх, z от хвоста к носу. */
const NODES: Record<string, [number, number, number]> = {
  nose: [0.5, 0.73, 0.992], brow: [0.6, 0.885, 0.955], ear: [0.72, 0.97, 0.896], jaw: [0.58, 0.65, 0.945], nape: [0.55, 0.955, 0.81], withers: [0.55, 0.855, 0.63],
  back: [0.55, 0.84, 0.47], croup: [0.55, 0.848, 0.315], rump: [0.55, 0.8, 0.145], t1: [0.5, 0.64, 0.106], t2: [0.5, 0.405, 0.108], t3: [0.5, 0.217, 0.1], t4: [0.5, 0.13, 0.046], tip: [0.5, 0.2, 0.002],
  chest: [0.62, 0.478, 0.735], elbow: [0.8, 0.405, 0.64], fk: [0.8, 0.27, 0.68], fp: [0.8, 0.03, 0.69], belly: [0.7, 0.377, 0.46], stifle: [0.85, 0.42, 0.315], hock: [0.8, 0.217, 0.177], hp: [0.8, 0.03, 0.27],
  fk2: [0.2, 0.27, 0.68], fp2: [0.2, 0.03, 0.69], hock2: [0.2, 0.217, 0.177], hp2: [0.2, 0.03, 0.27], stifle2: [0.15, 0.42, 0.315],
}
const PATHS = ['tip t4 t3 t2 t1 rump croup back withers nape ear brow nose jaw chest elbow belly stifle rump', 'stifle hock hp', 'withers elbow', 'chest fk fp', 'elbow fk', 'chest fk2 fp2', 'stifle2 hock2 hp2', 'croup stifle', 'rump stifle2']

const LINE_VERT = /* glsl */ `${RIG}
attribute vec3 aA, aB; uniform vec4 uTo; varying float vT, vS;
void main(){
  float k; vec4 a = viewMatrix*uTiger*vec4(rig(aA, k), 1.), b = viewMatrix*uTiger*vec4(rig(aB, k), 1.);
  vec4 c = mix(a, b, position.x);
  vec2 d = normalize(b.xy/-b.z - a.xy/-a.z + 1e-6);
  float px = -c.z*2./(projectionMatrix[1][1]*uTo.w);
  c.xy += vec2(-d.y, d.x)*position.y*px*1.5;
  vT = position.x; vS = position.y;
  gl_Position = projectionMatrix*c;
}`
const LINE_FRAG = /* glsl */ `varying float vT, vS; uniform vec4 uPose;
void main(){
  /* линия не доходит до звёзд, как на звёздной карте */
  float gap = smoothstep(.04, .12, min(vT, 1.-vT));
  float a = gap*(1.-vS*vS)*smoothstep(.72, 1., uPose.z)*(1.-smoothstep(0., .12, uPose.w));
  gl_FragColor = vec4(vec3(.42,.60,1.05)*a*.36, 0.);
}`

const quad = () => new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)

/** Когда что происходит с тигром, в единицах p. */
const FORM = [0.708, 0.75] as const
const WALK = [0.725, 0.787] as const
const LEAP = [0.782, 0.84] as const
const BURST = [0.824, 0.857] as const
/** Прыжок по кадрам: присел, оттолкнулся, вытянулся, тянется к земле. */
const LEAP_U = [0, 0.14, 0.3, 0.52, 0.8, 1]
const LEGS = [
  [0.3, 0.55, 1.05, 1.3, 1.0, 0.7],
  [0.35, 1.1, 0.5, 0, -0.05, 0],
  [0.42, 0.1, -0.6, -0.85, -0.6, -0.2],
  [0.2, 0.1, 0.25, 0.45, 0.5, 0.6],
]
/** Костёр загорается от искр. */
export const fireLit = (p: number) => step(0.84, 0.858, p)

export async function createTiger(kit: Real) {
  const res = await fetch('/models/tiger.bin')
  if (!res.ok) throw new Error('Не загрузилось: tiger.bin')
  const points = new Uint16Array(await res.arrayBuffer())
  const g = new InstancedBufferGeometry()
  g.setAttribute('position', quad())
  g.setIndex([0, 1, 2, 0, 2, 3])
  g.setAttribute('aP', new InstancedBufferAttribute(points, 4, true))
  g.instanceCount = points.length / 4
  const lines = PATHS.flatMap((path) => path.split(' ').flatMap((k, i, all) => (i ? [[NODES[all[i - 1]!]!, NODES[k]!] as const] : [])))
  const l = new InstancedBufferGeometry()
  l.setAttribute('position', new BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3))
  l.setIndex([0, 1, 2, 0, 2, 3])
  l.setAttribute('aA', new InstancedBufferAttribute(new Float32Array(lines.flatMap((s) => s[0])), 3))
  l.setAttribute('aB', new InstancedBufferAttribute(new Float32Array(lines.flatMap((s) => s[1])), 3))
  l.instanceCount = lines.length

  const body = new Matrix4()
  const pose = { value: [0, 0, 0, 0] }
  const to = { value: [FIRE.x, 0, FIRE.z, 768] }
  const far = { value: 1 }
  const legs = { value: [0, 0, 0, 0] }
  const uniforms = { uTiger: { value: body }, uPose: pose, uLegs: legs, uTo: to, uFar: far }
  const root = new Group()
  root.add(new Mesh(g, kit.make(STAR_VERT, STAR_FRAG, uniforms)), new Mesh(l, kit.make(LINE_VERT, LINE_FRAG, uniforms)))
  root.children.forEach((o, i) => {
    o.frustumCulled = false
    o.renderOrder = 540 + i
    o.layers.enable(1)
  })
  root.visible = false

  const target = new Vector3()
  const pos = new Vector3()
  const ahead = new Vector3()
  const fwd = new Vector3()
  const view = new Vector3()
  const up = new Vector3()
  const side = new Vector3()
  let tall = false
  /** Место на небе: азимут, высота в градусах, расстояние. */
  const place = (p: number, out: Vector3) => {
    const w = clamp01((p - WALK[0]) / (WALK[1] - WALK[0]))
    const u = clamp01((p - LEAP[0]) / (LEAP[1] - LEAP[0]))
    const az0 = tall ? lerp(3, 8, w) : lerp(-14, 2, w)
    const el0 = lerp(16.5, 16.2, w)
    const d = target.clone().sub(EYE)
    const az1 = Math.atan2(d.x, -d.z) / RAD
    const el1 = Math.asin(d.y / d.length()) / RAD
    // дуга: вбок почти ровно, вверх толчком, вниз с разгоном
    const e = Math.pow(u, 1.8)
    const az = lerp(az0, az1, u * (0.7 + 0.3 * u))
    const el = lerp(el0, el1 + 3, e) + Math.sin(Math.PI * u) * 3
    const dist = Math.exp(lerp(Math.log(330), Math.log(d.length()), e))
    out.set(Math.sin(az * RAD) * Math.cos(el * RAD), Math.sin(el * RAD), -Math.cos(az * RAD) * Math.cos(el * RAD)).multiplyScalar(dist).add(EYE)
    return dist
  }
  return {
    root,
    update(p: number, time: number, height: number, floor: number, aspect: number) {
      tall = aspect < 1
      root.visible = p > FORM[0] && p < BURST[1] + 0.003
      if (!root.visible) return
      target.set(FIRE.x, floor + 0.4, FIRE.z)
      const dist = place(p, pos)
      place(p + 0.0015, ahead)
      const leap = step(LEAP[0], LEAP[0] + 0.013, p)
      // на лету тигр виден сбоку: из направления убираем движение на зрителя
      view.copy(pos).sub(EYE).normalize()
      fwd.copy(ahead).sub(pos)
      fwd.addScaledVector(view, -fwd.dot(view) * 0.93)
      if (fwd.lengthSq() < 1e-6) fwd.set(1, 0, 0)
      fwd.normalize()
      // тело держится ближе к горизонту, чем путь: так читается прыжок, а не падение
      fwd.y = Math.max(-0.2, Math.min(0.3, fwd.y * 0.6)) * leap
      fwd.normalize()
      side.crossVectors(view, fwd).normalize()
      up.copy(side)
      if (up.y < 0) up.negate()
      side.crossVectors(up, fwd).normalize()
      far.value = side.dot(view) < 0 ? 1 : -1
      const size = 2 * dist * Math.tan(curve([LEAP[0], LEAP[1]], tall ? [10.5, 9] : [17, 13.5], p) * RAD)
      body.makeBasis(side, up, fwd).scale(ahead.setScalar(size))
      // точка опоры — середина тела
      pos.addScaledVector(fwd, -0.5 * size)
      body.setPosition(pos)
      const w = (p - WALK[0]) / (WALK[1] - WALK[0])
      const u = clamp01((p - LEAP[0]) / (LEAP[1] - LEAP[0]))
      legs.value = LEGS.map((k) => curve(LEAP_U, k, u))
      pose.value = [w * 14 + time * 1.5, leap, clamp01((p - FORM[0]) / (FORM[1] - FORM[0])), clamp01((p - BURST[0]) / (BURST[1] - BURST[0]))]
      to.value = [target.x, target.y, target.z, height]
    },
    dispose() {
      g.dispose()
      l.dispose()
    },
  }
}
