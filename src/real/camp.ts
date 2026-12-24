import { BufferAttribute, BufferGeometry, Mesh, PlaneGeometry } from 'three'
import type { Real } from './kit'
import { createMeadow, type Plan } from './meadow'
import { YURT_BOX } from './place'
import { CAMP_YURTS, DOZE, FIRE, HOME, shoreAt, TRAIL_GLSL } from './shore'

/** Коса с лагерем: земля, трава, три юрты с тёплым светом изнутри. Видна и на закате, и ночью. */
export async function createCamp(kit: Real, phone: boolean, home = true) {
  const meshes: Mesh[] = []
  const put = (m: Mesh, order: number, mirror = true) => {
    m.renderOrder = order
    m.frustumCulled = false
    if (mirror) m.layers.enable(1)
    meshes.push(m)
  }
  // земля косы: сетка гуще у воды
  const nx = 150
  const nz = 60
  const pos = new Float32Array((nx + 1) * (nz + 1) * 3)
  const ix: number[] = []
  for (let j = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++) {
      const x = -14 + (i / nx) * 150
      const z = -466 - (j / nz) ** 1.6 * 74
      pos.set([x, shoreAt(x, z), z], (j * (nx + 1) + i) * 3)
      if (j < nz && i < nx) {
        const a = j * (nx + 1) + i
        ix.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2)
      }
    }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(pos, 3))
  g.setIndex(ix)
  const glow = { value: 0.5 }
  const fire = { value: 0 }
  const lit = Array.from({ length: 3 }, () => ({ value: 0.6 }))
  const land = kit.make(
    /* glsl */ `varying vec3 vW; void main(){ vW = position; gl_Position = projectionMatrix*viewMatrix*vec4(position, 1.); }`,
    /* glsl */ `varying vec3 vW; uniform sampler2D uT; ${TRAIL_GLSL}
    void main(){
      if(vW.y < -.02) discard;
      vec4 t = texture2D(uT, vW.xz/1.7), t2 = texture2D(uT, vW.zx*.21 + .3);
      vec3 alb = toLin(t.rgb)*mix(.6, 1.4, t2.g); alb = mix(vec3(dot(alb, vec3(.3,.6,.1)))*vec3(1.2,1.,.76), alb, .3);
      float wet = 1. - smoothstep(.02, .16, vW.y + (t.a - .5)*.06); alb *= mix(1., .42, wet);
      /* тропа утоптана и светлее, у костра земля в золе */
      float path = 1. - smoothstep(.30, .85, trail(vW.xz) + (t2.g - .5)*.5); alb = mix(alb, vec3(dot(alb, vec3(.33)))*vec3(1.45,1.28,1.02)*(.75 + .5*t.a), path*.8);
      vec2 f = vW.xz - vec2(${FIRE.x.toFixed(2)}, ${FIRE.z.toFixed(2)}); alb *= 1. - .55*exp(-dot(f, f)*.7);
      ${home ? '' : `/* под лошадью тень */ vec2 h = (vW.xz - vec2(${DOZE.x.toFixed(2)}, ${DOZE.z.toFixed(2)}))/vec2(1.5, .75); alb *= 1. - .75*exp(-dot(h, h)*1.2);`}
      vec3 c = alb*(uAmb*.8 + uLight*max(uSun.y, 0.)*1.2 + fireOn(vW)*(.55 + .9*t.a));
      gl_FragColor = vec4(air(c, vW, 1.), 1.);
    }`,
    { uT: { value: kit.pics.ground! } },
    false,
  )
  put(new Mesh(g, land), 200)
  const plan: Plan = {
    ground: shoreAt,
    belts: [[-470, -505, 3.4, 0.12, 0.72]],
    half: () => 70,
    cuts: [-492.5, -482.5, -476],
    near: 9,
    yurts: CAMP_YURTS,
    bare: (x, z) => shoreAt(x, z) < 0.05 || Math.hypot(x - FIRE.x, z - FIRE.z) < 1.8 || x < -8 || (!home && Math.abs(x - 22) < 11 && z > -486 && Math.hypot(x - HOME.x, z - HOME.z) > 3.4 && z > -478 - (x - 22) * 0.6),
    stipa: 0.62,
  }
  const grass = await createMeadow(kit, phone ? 0.4 : 0.8, plan)
  grass.layers.forEach((m, i) => put(m, 210 + i * 10))
  CAMP_YURTS.forEach((y, i) => {
    // ночью первая юрта стоит настоящая, с открытой дверью
    if (!i && !home) return
    const m = kit.make(
      /* glsl */ `varying vec3 vW; varying vec2 vU; void main(){ vU = vec2(uv.x, 1. - uv.y); vec4 w = modelMatrix*vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
      /* glsl */ `varying vec3 vW; varying vec2 vU; uniform sampler2D uA, uS; uniform float uWarm, uGlow, uFire;
      void main(){
        vec2 uv = vec2((vU.x*.996 + .002 + ${y.k}.)*.5, vU.y); vec4 a = texture2D(uA, uv); if(a.a < .004) discard;
        vec3 alb = toLin(a.rgb);
        vec3 c = alb*uAmb*.95 + toLin(texture2D(uS, uv).rgb)*uLight*1.9;
        /* огонь внутри: войлок просвечивает у пола и под куполом, решётка держит тень */
        vec2 q = vec2((vU.x - .5)*2., 1. - vU.y); float wall = smoothstep(.10, .16, q.y)*(1. - smoothstep(.45, .62, q.y));
        float dome = smoothstep(.40, .52, q.y)*(1. - smoothstep(.80, .97, q.y));
        float lat = .72 + .28*smoothstep(.25, .5, abs(fract(q.x*11. + q.y*13.) - .5))*smoothstep(.25, .5, abs(fract(q.x*11. - q.y*13.) - .5));
        float breath = .92 + .08*sin(uTime*3.1 + ${(i * 2.1).toFixed(1)}) + .05*sin(uTime*7.7);
        c += vec3(1.,.44,.13)*alb*(wall*lat*.75 + dome*.5)*exp(-q.x*q.x*1.3)*uWarm*uGlow*breath*2.2;
        ${i === 0 ? '/* свет костра на ближней юрте */ c += alb*vec3(1.,.50,.19)*uFire*.4*smoothstep(.9, -.6, q.x)*(.8 + .2*sin(uTime*9.));' : ''}
        gl_FragColor = vec4(air(c, vW, 1.)*a.a, a.a);
      }`,
      { uA: { value: kit.pics['yurts-a']! }, uS: { value: kit.pics['yurts-s0']! }, uWarm: lit[i]!, uGlow: glow, uFire: fire },
    )
    const mesh = new Mesh(new PlaneGeometry(1, 1), m)
    mesh.scale.set(YURT_BOX.half * 2 * y.s, (YURT_BOX.y1 - YURT_BOX.y0) * y.s, 1)
    mesh.position.set(y.x, shoreAt(y.x, y.z) + ((YURT_BOX.y1 + YURT_BOX.y0) / 2) * y.s, y.z)
    put(mesh, 210 + plan.cuts.filter((c) => c < y.z).length * 10 - 4)
  })
  return {
    meshes,
    fire,
    /** pick: юрта, на цену которой навели. */
    update(pick: number, warm: number) {
      glow.value = warm
      lit.forEach((v, i) => (v.value += ((pick === i ? 2.4 : pick < 0 ? 0.8 : 0.45) - v.value) * 0.08))
    },
    thin: grass.thin,
    dispose: () => grass.dispose(),
  }
}
export type Camp = Awaited<ReturnType<typeof createCamp>>
