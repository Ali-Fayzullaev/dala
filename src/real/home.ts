import { BufferAttribute, BufferGeometry, Mesh, Vector3 } from 'three'
import type { Real } from './kit'
import { createFire, flicker } from './fire'
import { HOME, shoreAt } from './shore'

/** Юрта, в которую входит человек. Местные оси рендера: x вправо от двери, y вглубь, z вверх. */
const S = 1.08
const [C, N] = [Math.cos(HOME.turn), Math.sin(HOME.turn)]
const BASE = shoreAt(HOME.x, HOME.z)
const toWorld = (x: number, y: number, z: number): [number, number, number] => [HOME.x + S * (C * x - N * y), BASE + S * z, HOME.z + S * (-N * x - C * y)]
/** Точки съёмки внутри и снаружи. */
const IN = [0, -2.42, 1.0] as const
const OUT = [-0.9, -9.2, 1.7] as const
/** Дверь снята ещё раз, с трёх метров: плоскость карточки в 3.15 м от этой точки. */
const NEAR = [0, -6.2, 1.45] as const
const RAD = Math.PI / 180
const [R, WALL, RISE] = [3.05, 1.55, 1.6]

function sheet(nx: number, ny: number, f: (i: number, j: number) => [number, number, number], uv: (i: number, j: number, p: [number, number, number]) => [number, number], keep: (a: number, b: number) => boolean = () => true) {
  const pos = new Float32Array(nx * ny * 3)
  const loc = new Float32Array(nx * ny * 3)
  const tex = new Float32Array(nx * ny * 2)
  const ix: number[] = []
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i
      const p = f(i, j)
      loc.set(p, k * 3)
      pos.set(toWorld(...p), k * 3)
      tex.set(uv(i, j, p), k * 2)
      if (i < nx - 1 && j < ny - 1 && keep(i, j)) ix.push(k, k + 1, k + nx, k + nx, k + 1, k + nx + 1)
    }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(pos, 3))
  g.setAttribute('aLoc', new BufferAttribute(loc, 3))
  g.setAttribute('uv', new BufferAttribute(tex, 2))
  g.setIndex(ix)
  return g
}

export function createHome(kit: Real, depth: ArrayBuffer) {
  const burn = { value: 0 }
  const sway = { value: 0 }
  const camp = { value: 0 }
  const hearth = { value: 0 }
  // внутри: каждая точка панорамы отодвинута на свою даль
  const d = new Uint16Array(depth)
  const [nx, ny] = [200, 163]
  const room = sheet(
    nx,
    ny,
    (i, j) => {
      const az = (((i + 0.5) / nx) * 160 - 80) * RAD
      const el = (78 - ((j + 0.5) / ny) * 130) * RAD
      const r = (d[j * nx + i]! / 65535) * 8
      return [IN[0] + Math.sin(az) * Math.cos(el) * r, IN[1] + Math.cos(az) * Math.cos(el) * r, IN[2] + Math.sin(el) * r]
    },
    (i, j) => [(i + 0.5) / nx, (j + 0.5) / ny],
  )
  const inside = new Mesh(
    room,
    kit.make(
      /* glsl */ `varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix*viewMatrix*vec4(position, 1.); }`,
      /* glsl */ `varying vec2 vU; uniform sampler2D uF, uA, uG; uniform float uBurn, uSway;
      void main(){
        vec4 f = texture2D(uF, vU); if(f.a < .004) discard;
        /* два положения пламени: тени на стенах качаются */
        float g = texture2D(uG, vU).r*2.;
        vec3 c = toLin(f.rgb)*3.*mix(1., g, uSway)*vec3(1.,.47,.165)*uBurn + toLin(texture2D(uA, vU).rgb)*.35*uAmb*3.;
        gl_FragColor = vec4(c*f.a, f.a);
      }`,
      { uF: { value: kit.pics['room-f']! }, uA: { value: kit.pics['room-a']! }, uG: { value: kit.pics['room-g']! }, uBurn: burn, uSway: sway },
    ),
  )
  inside.renderOrder = 500
  // снаружи: картинка с тропы натянута на стену, свод и землю
  const project = (_i: number, _j: number, p: [number, number, number]): [number, number] => {
    const k = 9.2 / Math.max(0.4, p[1] - OUT[1])
    return [(OUT[0] + (p[0] - OUT[0]) * k + 4.6) / 9.2, (4.2 - (OUT[2] + (p[2] - OUT[2]) * k)) / 4.9]
  }
  const [wx, wy] = [97, 40]
  const shell = sheet(
    wx,
    wy,
    (i, j) => {
      const a = (i / (wx - 1) - 0.5) * 200 * RAD
      const v = j / (wy - 1)
      // стена, потом свод; чуть больше настоящего, чтобы край держала прозрачность
      const q = Math.max(0, (v - 0.3) / 0.7)
      const r = v < 0.3 ? R + 0.07 : (R + 0.07) * (1 - 0.95 * q ** 1.12)
      const z = v < 0.3 ? -0.15 + (v / 0.3) * (WALL + 0.17) : WALL + 0.02 + (RISE + 0.12) * (1 - (1 - q) ** 1.42)
      return [Math.sin(a) * r, -Math.cos(a) * r, z]
    },
    project,
  )
  const floor = sheet(30, 24, (i, j) => [-4.8 + (i / 29) * 9.6, -6.6 + (j / 23) * 7, -0.02], project)
  const skin = (ground: boolean) =>
    kit.make(
      /* glsl */ `attribute vec3 aLoc; varying vec3 vL, vW; varying vec2 vU, vN; void main(){ vU = uv; vL = aLoc; vW = position;
        float k = 3.15/max(.3, aLoc.y - ${NEAR[1].toFixed(1)}); vN = vec2((aLoc.x*k + 1.6)/3.2, (2.42 - (${NEAR[2].toFixed(2)} + (aLoc.z - ${NEAR[2].toFixed(2)})*k))/2.54); gl_Position = projectionMatrix*viewMatrix*vec4(position, 1.); }`,
      /* glsl */ `varying vec3 vL, vW; varying vec2 vU, vN; uniform sampler2D uA, uF, uDa, uDf; uniform float uCamp, uHearth;
      void main(){
        if(vU.x < 0. || vU.x > 1. || vU.y < 0. || vU.y > 1.) discard;
        ${ground ? '' : `/* глубины у карточек нет: стороны, повёрнутые от камеры, прячем сами */
        vec3 n = normalize(cross(dFdx(vW), dFdy(vW))), from = vW - vec3(${HOME.x.toFixed(2)}, ${BASE.toFixed(3)} + .6, ${HOME.z.toFixed(2)}); n *= sign(dot(n, from));
        if(dot(n, cameraPosition - vW) < 0.) discard;`}
        vec4 a = texture2D(uA, vU); vec3 f = texture2D(uF, vU).rgb;
        ${ground ? '' : '/* у двери снимок крупнее */ vec2 e = smoothstep(vec2(0.), vec2(.10, .08), vN)*smoothstep(vec2(0.), vec2(.10, .08), 1. - vN); float close = e.x*e.y*smoothstep(.60, .42, abs(atan(vL.x, -vL.y))); if(close > .001){ a = mix(a, texture2D(uDa, vN), close); f = mix(f, texture2D(uDf, vN).rgb, close); }'}
        if(a.a < .004) discard;
        ${ground ? 'float yard = step(length(vL.xy), 3.2); if(yard > .5) discard;' : `
        /* проём двери открыт: за ним настоящая комната */
        float gap = (1. - smoothstep(.405, .43, abs(vL.x + .02)))*(1. - smoothstep(1.39, 1.42, vL.z))*step(vL.y, 0.); a *= 1. - gap;`}
        vec3 c = toLin(a.rgb)*uAmb*(1. - ${ground ? '1.' : '0.'}) + toLin(f)*3.*vec3(1.,.50,.19)*uCamp;
        /* свет очага из двери ложится на порог и косяк */
        float spill = exp(-pow((vL.x + .02)/${ground ? '(.55 + (-2.6 - vL.y)*.35)' : '.62'}, 2.)*2.)*${ground ? 'smoothstep(-6.6, -3., vL.y)' : 'smoothstep(1.9, 1., vL.z)*step(vL.y, 0.)*(.35 + 1.3*smoothstep(.68, .62, abs(vL.x)))'};
        c += vec3(1.,.45,.15)*spill*uHearth*${ground ? '0.' : 'toLin(a.rgb)'};
        c *= smoothstep(.15, 1.9, distance(vW, cameraPosition));
        gl_FragColor = ${ground ? 'vec4(c, a.a*.8)' : 'vec4(c*a.a, a.a)'};
      }`,
      { uA: { value: kit.pics['home-a']! }, uF: { value: kit.pics['home-f']! }, uDa: { value: kit.pics['door-a']! }, uDf: { value: kit.pics['door-f']! }, uCamp: camp, uHearth: hearth },
    )
  const yard = new Mesh(floor, skin(true))
  // пол у порога и земля перед дверью, снятые сверху: сюда не смотрела камера комнаты
  const step = new Mesh(
    sheet(
      21,
      33,
      (i, j) => {
        const [x, y] = [-1.9 + (i / 20) * 3.8, -1.1 - (j / 32) * 4.8]
        const [wx, , wz] = toWorld(x, y, 0)
        const out = Math.min(1, Math.max(0, (-3.0 - y) / 0.5))
        return [x, y, 0.024 * (1 - out) + ((shoreAt(wx, wz) - BASE) / S + 0.03) * out]
      },
      (i, j) => [i / 20, j / 32],
    ),
    kit.make(
      /* glsl */ `attribute vec3 aLoc; varying vec3 vL, vW; varying vec2 vU; void main(){ vU = uv; vL = aLoc; vW = position; gl_Position = projectionMatrix*viewMatrix*vec4(position, 1.); }`,
      /* glsl */ `varying vec3 vL, vW; varying vec2 vU; uniform sampler2D uA, uF, uT; uniform float uBurn;
      void main(){
        vec4 f = texture2D(uF, vU); vec3 sky = toLin(texture2D(uA, vU).rgb), hot = vec3(1.,.47,.165)*uBurn;
        /* предметы: ковры и порог */
        vec3 c = toLin(f.rgb)*3.*hot + sky*(uAmb*1.05 + fireOn(vW)*step(vL.y, -3.05)*.8);
        /* земля: на неё из двери ложится только свет */
        vec3 alb = toLin(texture2D(uT, vW.xz/1.7).rgb), spill = alb*toLin(f.rgb)*1.5*hot*9.;
        vec2 e = smoothstep(vec2(0.), vec2(.09, .06), vU)*smoothstep(vec2(0.), vec2(.09, .06), 1. - vU); float edge = e.x*e.y;
        /* там, где пол видела камера комнаты, края сходят на нет */
        edge = mix(1., edge, max(smoothstep(.85, 1.2, distance(vL.xy, vec2(0., -2.42))), step(vL.y, -3.05)));
        gl_FragColor = vec4(mix(spill, c, f.a)*edge, f.a*edge);
      }`,
      { uA: { value: kit.pics['sill-a']! }, uF: { value: kit.pics['sill-f']! }, uT: { value: kit.pics.ground! }, uBurn: burn },
    ),
  )
  step.renderOrder = 501
  const wall = new Mesh(shell, skin(false))
  yard.renderOrder = 236
  wall.renderOrder = 505
  const at = new Vector3(...toWorld(0, 0, 0.12))
  const flame = createFire(kit, at, 0.78, hearth, 26)
  flame[0].renderOrder = 502
  flame[1].renderOrder = 503
  const meshes = [inside, yard, step, wall, ...flame]
  meshes.forEach((m) => (m.frustumCulled = false))
  wall.layers.enable(1)
  return {
    meshes,
    /** lit: горит ли костёр на берегу. */
    update(p: number, time: number, lit: number) {
      const f = flicker(time)
      camp.value = lit * 9 * f
      const warm = 0.75 + 0.25 * Math.min(1, Math.max(0, (p - 0.9) / 0.04))
      burn.value = 0.46 * f * warm
      sway.value = 0.5 + 0.5 * Math.sin(time * 5.3 + Math.sin(time * 2.1) * 2)
      hearth.value = 0.85 * f
      // порог пройден: снаружи больше ничего не видно
      wall.visible = yard.visible = p < 0.93
      inside.visible = step.visible = p > 0.8
      flame.forEach((m) => (m.visible = p > 0.8))
    },
  }
}
