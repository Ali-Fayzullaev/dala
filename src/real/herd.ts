import { Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, type IUniform } from 'three'
import type { Real } from './kit'

/** Кадр лошади: ширина 3.1 м, пропорция 5 к 4, копыта у нижнего края. */
const W = 3.1
const H = W * 0.8
const LOW = 1.08 - H / 2
/** Движения в листах кадров: первый кадр, сколько кадров, длина шага в метрах, время шага. */
export const GAIT = { side: [0, 24, 1.9, 1.14], quarter: [24, 24, 1.9, 1.2], canter: [0, 20, 3.3, 0.72], stand: [48, 0, 0, 1] } as const
export type Horse = {
  x: number
  z: number
  size: number
  /** 0 гнедая, 1 вороная, 2 рыжая, 3 серая, 4 буланая */
  coat: number
  gait: keyof typeof GAIT
  /** Для стоящих номер позы 0–5, для идущих доля шага. */
  phase: number
}
type Options = {
  atlas: 'horses' | 'steed' | 'gallop'
  cols: number
  rows: number
  list: readonly Horse[]
  /** Путь влево замкнут за краями кадра. */
  way: { from: number; length: number; shift: number }
  dust?: number
  /** Брызги: табун идёт по мелкой воде. */
  spray?: boolean
  /** Свои часы вместо общего времени. */
  clock?: IUniform<number>
  /** Яркость прибавлена при упаковке, чтобы тёмная шерсть не потеряла ступени. */
  gain?: number
}

export const COAT = /* glsl */ `
/* масть: корпус отличаем от гривы и чулок по насыщенности */
vec3 coat(vec3 c, float k){
  float l = dot(c, vec3(.3,.6,.1)), body = smoothstep(.22, .55, (c.r - c.b)/max(c.r, .002));
  if(k < .5) return c;
  if(k < 1.5) return c*mix(vec3(.8), vec3(.22,.26,.36), body);
  if(k < 2.5) return l*mix(vec3(3.6,1.7,.75), vec3(2.6,1.15,.48), body);
  if(k < 3.5) return l*mix(vec3(4.2,4.1,4.), vec3(5.4,5.2,4.9), body);
  return c*mix(vec3(1.), vec3(2.1,2.4,2.2), body);
}`

/** Табун: снятые с модели кадры шага, край светится против солнца. За копытами пыль. */
export function createHerd(kit: Real, o: Options) {
  const list = [...o.list].sort((a, b) => a.z - b.z)
  const n = list.length
  const at = new Float32Array(n * 4)
  const kind = new Float32Array(n * 4)
  const step = new Float32Array(n * 2)
  list.forEach((h, i) => {
    const g = GAIT[h.gait]
    at.set([h.x, h.z, h.size, h.phase], i * 4)
    kind.set([g[0], g[1], h.coat, (i * 0.618) % 1], i * 4)
    step.set([g[2], g[3] * (0.93 + 0.14 * ((i * 0.37) % 1)) * Math.sqrt(h.size)], i * 2)
  })
  const geometry = () => {
    const g = new InstancedBufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0], 3))
    g.setIndex([0, 1, 2, 1, 3, 2])
    g.setAttribute('aAt', new InstancedBufferAttribute(at, 4))
    g.setAttribute('aKind', new InstancedBufferAttribute(kind, 4))
    g.setAttribute('aStep', new InstancedBufferAttribute(step, 2))
    g.instanceCount = n
    return g
  }
  const f = (v: number) => v.toFixed(3)
  // скорость равна длине шага, делённой на его время: копыто в опоре стоит на месте. Строй держит общая скорость
  const MOVE = /* glsl */ `uniform float uClock; attribute vec4 aAt, aKind; attribute vec2 aStep; varying vec3 vW; varying vec2 vU; varying vec4 vF;
    const float SPEED = ${f(GAIT[list.find((h) => h.gait !== 'stand')?.gait ?? 'side'][2] / GAIT[list.find((h) => h.gait !== 'stand')?.gait ?? 'side'][3])};
    float moving(){ return step(.5, aKind.y); }
    float walkX(){ return mix(aAt.x, ${f(o.way.from)} - mod(uClock*SPEED + ${f(o.way.shift)} - aAt.x, ${f(o.way.length)}), moving()); }`
  const clock = o.clock ?? kit.shared.uTime
  const horses = kit.make(
    /* glsl */ `${MOVE}
    void main(){
      float x = walkX(), beat = uClock*SPEED/max(aStep.x*aAt.z, .1);
      float k = mix(aAt.w, floor(fract(beat + aAt.w)*aKind.y), moving());
      vec3 p = vec3(x + (position.x - .5)*${f(W)}*aAt.z, ground(vec2(x, aAt.y)) + (position.y*${f(H)} + ${f(LOW)})*aAt.z, aAt.y);
      vW = p; vU = vec2(position.x, 1. - position.y); vF = vec4(aKind.x + k, aKind.z, aKind.w, 0.);
      gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.);
    }`,
    /* glsl */ `varying vec3 vW; varying vec2 vU; varying vec4 vF; uniform sampler2D uA, uS;
    ${COAT}
    vec2 cell(vec2 u, float k){ return (vec2(mod(k, ${f(o.cols)}), floor(k/${f(o.cols)})) + clamp(u, .01, .99))/vec2(${f(o.cols)}, ${f(o.rows)}); }
    void main(){
      float k = floor(vF.x + .5);
      vec4 a = texture2D(uA, cell(vU, k)); if(a.a < .01) discard;
      vec3 s = toLin(texture2D(uS, cell(vU, k)).rgb), A = toLin(a.rgb)/${f(o.gain ?? 3)};
      vec3 v = normalize(vW - cameraPosition); float back = pow(max(dot(v, uSun), 0.), 5.);
      /* шерсть и грива на просвет: тонкая кайма со стороны солнца */
      vec2 t = normalize(vec2(uSun.x - v.x, -.9*uSun.y - .05));
      float rim = a.a*(1. - texture2D(uA, cell(vU + t*.012, k)).a)*mix(.3, 1., vn(vU*vec2(17.,14.) + vF.z*30.));
      float vis = mix(.25, 1., sunAt(vW)), grey = step(2.5, vF.y);
      vec3 c = coat(A, vF.y)*uAmb*.85 + uLight*vis*(coat(s*.45, min(vF.y, 0.))*mix(1., 1.6, grey) + rim*vec3(.62,.44,.26)*.55)*(.15 + .85*back)*smoothstep(-.1, .4, 1. - vU.y);
      gl_FragColor = vec4(air(c, vW, .8)*a.a, a.a);
    }`,
    { uA: { value: kit.pics[`${o.atlas}-a`]! }, uS: { value: kit.pics[`${o.atlas}-s0`]! }, uClock: clock },
  )
  const meshes = [new Mesh(geometry(), horses)]
  if (o.dust) {
    const dust = kit.make(
      /* glsl */ `${MOVE}
      void main(){
        float x = walkX() + 1.2;
        vec3 p = vec3(x + (position.x - .22)*9.5, ground(vec2(x, aAt.y)) - .1 + position.y*2.6, aAt.y + .25);
        if(moving() < .5) p.y -= 900.;
        vW = p; vU = position.xy; vF = vec4(aKind.w*40., aAt.z, x, 0.);
        gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.);
      }`,
      /* glsl */ `varying vec3 vW; varying vec2 vU; varying vec4 vF;
      void main(){
        /* клубы стоят над землёй там, где прошли копыта, и медленно тают */
        vec2 u = clamp(vU, 0., 1.), q = vec2(vW.x*.62, vW.y*1.05 - uTime*.12) + vF.x;
        float n = fbm(q + fbm(q*1.9 + uTime*.06)*1.4);
        float rise = .16 + .62*u.x;
        float a = smoothstep(0., .16, u.x)*(1. - u.x)*smoothstep(.02, .42, u.y)*1.25*exp(-u.y*u.y/(rise*rise)*2.4)*smoothstep(.30, .74, n)*${f(o.dust)};
        vec3 v = normalize(vW - cameraPosition); float back = pow(max(dot(v, uSun), 0.), 9.);
        vec3 c = vec3(.60,.56,.44)*(uAmb*.55 + uLight*(.10 + .62*back)*sunAt(vW));
        a = min(a, .85);
        gl_FragColor = vec4(c*a, a);
      }`,
      { uClock: clock },
    )
    meshes.push(new Mesh(geometry(), dust))
  }
  if (o.spray) {
    const spray = kit.make(
      /* glsl */ `${MOVE}
      void main(){
        float x = walkX() + .35;
        vec3 p = vec3(x + (position.x - .42)*4.4*aAt.z, -.03 + position.y*1.7*aAt.z, aAt.y + .3);
        vW = p; vU = position.xy; vF = vec4(aKind.w*40., uClock*SPEED/max(aStep.x*aAt.z, .1) + aAt.w, x, aAt.z);
        gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.);
      }`,
      /* glsl */ `varying vec3 vW; varying vec2 vU; varying vec4 vF;
      /* капли летят по дугам от каждого удара копыт */
      void main(){
        vec2 q = vec2((vU.x - .42)*4.4, vU.y*1.7); float beads = 0., fog = 0.;
        for(int j=0;j<3;j++){
          float beat = vF.y*2. + float(j)*.37, id = floor(beat) + float(j)*17. + vF.x, t = fract(beat)*.62;
          vec2 o = vec2(mix(-1., .9, h21(vec2(id, 3.))) + t*1.9, 0.);
          for(int i=0;i<20;i++){
            float n = float(i); vec2 r = vec2(h21(vec2(id, n)), h21(vec2(n, id + 7.)));
            vec2 v = vec2(mix(-2.1, 1.3, r.x), mix(1.4, 5.0, r.y*r.y)), c = o + v*t - vec2(0., 4.9*t*t), d = q - c;
            /* капля вытянута по скорости */
            vec2 w = normalize(v - vec2(0., 9.8*t)); d = vec2(dot(d, w)*.55, dot(d, vec2(-w.y, w.x)));
            float s = mix(.006, .019, r.x*r.y);
            beads += exp(-dot(d, d)/(s*s))*step(0., c.y)*(1. - t*1.1);
          }
          vec2 m = (q - o - vec2(-.2, .18 + t*.9))/vec2(.55 + t*.9, .26 + t*.8);
          fog += exp(-dot(m, m)*1.7)*(1. - t/.62)*fbm(q*3.4 + id - vec2(0., t*3.));
        }
        vec3 v = normalize(vW - cameraPosition); float back = pow(max(dot(v, uSun), 0.), 6.);
        float a = min(fog*.85*smoothstep(0., .12, vU.y + .06) + beads*1.1, .92);
        vec3 c = vec3(.85)*(uAmb*.8 + uLight*(.12 + .85*back)*(1. + 1.6*min(beads, 1.)));
        gl_FragColor = vec4(c*a, a);
      }`,
      { uClock: clock },
    )
    meshes.push(new Mesh(geometry(), spray))
  }
  meshes.forEach((m) => (m.frustumCulled = false))
  return meshes
}
