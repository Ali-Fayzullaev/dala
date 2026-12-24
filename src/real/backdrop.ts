import { BufferAttribute, BufferGeometry, Float32BufferAttribute, Mesh, PlaneGeometry } from 'three'
import type { Real } from './kit'
import { groundAt, LETTERS, YURT_BOX, YURTS } from './place'

/** Небо и горы одним проходом: это карта вокруг зрителя, горы дальше километра. */
export function createBackdrop(kit: Real) {
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute([-1, -1, 1, 3, -1, 1, -1, 3, 1], 3))
  const m = kit.make(
    /* glsl */ `varying vec3 vDir;
    void main(){ vDir = transpose(mat3(viewMatrix))*vec3(position.x/projectionMatrix[0][0], position.y/projectionMatrix[1][1], -1.); gl_Position = vec4(position.xy, 1., 1.); }`,
    /* glsl */ `varying vec3 vDir; uniform sampler2D uA, uS;
    void main(){
      vec3 d = normalize(vDir); float az = atan(d.x, -d.z), el = asin(d.y);
      float ang = acos(clamp(dot(d, uSun), -1., 1.));
      /* выдержка по солнцу: вдали от него небо плотное, серо-голубое */
      vec3 sky = skyFlow(az, el, 0.)*mix(.46, mix(1.05, .62, clamp((uSun.y - .10)/.045, 0., 1.)), exp(-ang*ang*5.5));
      /* диск солнца в натуральную величину, вокруг ореол воздуха */
      sky += uLight*(220.*(1. - smoothstep(.0042, .0056, ang)) + 5.*exp(-ang*42.) + mix(.36, .16, clamp((uSun.y - .10)/.045, 0., 1.))*exp(-ang*9.));
      vec2 uv = vec2(az/2.0944 + .5, (.418879 - el)/.445059);
      vec3 col = sky;
      if(uv.y > 0.){
        vec4 a = texture2D(uA, uv, .6);
        vec2 q = vec2(uv.x, clamp(uv.y, .002, .998)/3.);
        float s1 = texture2D(uS, q, .3).r, s2 = texture2D(uS, q + vec2(0., 1./3.), .3).r;
        float dist = 300.*exp(5.2983*texture2D(uS, q + vec2(0., 2./3.)).r);
        float k = clamp((asin(uSun.y) - .0873)/.1047, 0., 1.), s = mix(s1, s2, k); s = s*s*1.1;
        vec3 c = toLin(a.rgb)*uAmb*.95 + s*uLight*vec3(1.,.96,.9)*.9;
        /* дальние хребты тонут в дымке, у подножий она гуще */
        vec3 T = exp(-dist*(vec3(1./38000., 1./32000., 1./25000.) + exp(-max(el, 0.)*46.)*(.4 + .6*uMist)/9000.));
        c = c*T + hazeAt(d)*(1. - T)*.84;
        col = mix(sky, c, smoothstep(.05, .95, a.a));
      }
      gl_FragColor = vec4(col, 1.);
    }`,
    { uA: { value: kit.pics['mnt-a']! }, uS: { value: kit.pics['mnt-s0']! } },
    false,
  )
  m.depthWrite = m.depthTest = false
  const mesh = new Mesh(g, m)
  mesh.frustumCulled = false
  mesh.renderOrder = -10
  return mesh
}

/** Земля под травой: фототекстура, дальше цвет переходит в сплошную траву. */
export function createLand(kit: Real, groundAt: (x: number, z: number) => number, soil = 0.85) {
  const xs: number[] = []
  for (let x = 0, d = 0.5; x < 420; x += d, d *= 1.04) {
    if (x) xs.unshift(-x)
    xs.push(x)
  }
  const zs: number[] = []
  for (let z = 8, d = 0.45; z > -520; z -= d, d = z > -16 ? 0.45 : d * 1.022) zs.push(z)
  const pos = new Float32Array(xs.length * zs.length * 3)
  zs.forEach((z, j) => xs.forEach((x, i) => pos.set([x, groundAt(x, z), z], (j * xs.length + i) * 3)))
  const ix: number[] = []
  for (let j = 0; j < zs.length - 1; j++)
    for (let i = 0; i < xs.length - 1; i++) {
      const a = j * xs.length + i
      const b = a + xs.length
      ix.push(a, b, a + 1, a + 1, b, b + 1)
    }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(pos, 3))
  g.setIndex(ix)
  g.computeVertexNormals()
  const m = kit.make(
    /* glsl */ `varying vec3 vW, vN; void main(){ vW = position; vN = normal; gl_Position = projectionMatrix*viewMatrix*vec4(position, 1.); }`,
    /* glsl */ `varying vec3 vW, vN; uniform sampler2D uT;
    void main(){
      float d = length(vW - cameraPosition);
      vec2 q = vW.xz/1.7; vec4 t = texture2D(uT, q), t2 = texture2D(uT, mat2(.8,.6,-.6,.8)*q*.37 + .3);
      vec3 alb = toLin(t.rgb)*mix(.75, 1.5, t2.g);
      /* сухой суглинок: у исходной фотографии почва рыжая */
      alb = mix(vec3(dot(alb, vec3(.3,.6,.1)))*vec3(1.22,1.,.74), alb, .22);
      vec3 n = normalize(vN);
      float hump = (t.a - .5);
      float far_ = smoothstep(14., 70., d);
      float patch_ = fbm(vW.xz*vec2(.05,.09) + 4.);
      vec3 grass = mix(vec3(.080,.078,.034), vec3(.185,.150,.078), smoothstep(.3,.7,patch_))*mix(.45, 1.35, fbm(vW.xz*vec2(.35,.55)));
      alb = mix(alb*${soil.toFixed(2)}, grass, far_);
      float vis = sunAt(vW + vec3(0.,.25,0.));
      float dl = max(dot(n, uSun) + hump*.16*(1.-far_), 0.);
      /* под травой темно: небо видно сквозь стебли, солнце почти не достаёт */
      vec3 c = alb*(uAmb*mix(.80, .62, far_) + uLight*vis*(dl*mix(.9, 1., far_) + far_*.085*(.6 + .8*gust(vW.xz))));
      gl_FragColor = vec4(air(c, vW, 1.), 1.);
    }`,
    { uT: { value: kit.pics.ground } },
    false,
  )
  const mesh = new Mesh(g, m)
  mesh.frustumCulled = false
  return mesh
}

const CARD = /* glsl */ `varying vec3 vW; varying vec2 vU; void main(){ vU = vec2(uv.x, 1.-uv.y); vec4 w = modelMatrix*vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`

/** Плоскость, на которую наложен рендер из Blender, снятый с той же точки. */
function picture(kit: Real, a: 'letters', x0: number, x1: number, y0: number, y1: number, z: number, rect: [number, number]): Mesh
function picture(kit: Real, a: 'yurts', x0: number, x1: number, y0: number, y1: number, z: number, rect: [number, number]): Mesh
function picture(kit: Real, a: 'letters' | 'yurts', x0: number, x1: number, y0: number, y1: number, z: number, rect: [number, number]) {
  const m = kit.make(
    CARD,
    /* glsl */ `varying vec3 vW; varying vec2 vU; uniform sampler2D uA, uS; uniform vec4 uR;
    void main(){
      vec2 uv = vec2(mix(uR.x, uR.y, vU.x), vU.y);
      vec4 a = texture2D(uA, uv); if(a.a < .004) discard;
      vec3 c = toLin(a.rgb)*uAmb*uR.z + toLin(texture2D(uS, uv).rgb)*uLight*uR.w;
      gl_FragColor = vec4(air(c, vW, 1.)*a.a, a.a);
    }`,
    { uA: { value: kit.pics[`${a}-a`]! }, uS: { value: kit.pics[`${a}-s0`]! }, uR: { value: [...rect, ...(a === 'letters' ? [0.5, 1.15] : [0.95, 1.9])] } },
  )
  const mesh = new Mesh(new PlaneGeometry(1, 1), m)
  mesh.scale.set(x1 - x0, y1 - y0, 1)
  mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, z)
  mesh.frustumCulled = false
  return mesh
}

export function createLetters(kit: Real) {
  const L = LETTERS
  const y = groundAt(34, L.z)
  const mesh = picture(kit, 'letters', L.x0, L.x1, y + L.y0, y + L.y1, L.z, [0, 1])
  const width = L.x1 - L.x0
  return {
    mesh,
    /** На узком экране слово меньше и стоит по центру взгляда. */
    fit(aspect: number, halfWidth: number, centre: number) {
      const k = Math.min(1, (halfWidth * 1.86) / (width - 6))
      const wide = Math.min(1, Math.max(0, (aspect - 0.7) / 0.8))
      mesh.scale.set(width * k, (L.y1 - L.y0) * k, 1)
      mesh.position.x = centre + ((L.x0 + L.x1) / 2 - centre) * wide
      mesh.position.y = y + ((L.y0 + L.y1) / 2) * k
      mesh.updateMatrixWorld(true)
    },
  }
}

export const createYurts = (kit: Real) =>
  YURTS.map((p, i) => {
    const y = groundAt(p.x, p.z)
    return picture(kit, 'yurts', p.x - YURT_BOX.half, p.x + YURT_BOX.half, y + YURT_BOX.y0, y + YURT_BOX.y1, p.z, [i / 2 + 0.001, (i + 1) / 2 - 0.001])
  })

/** Дым из дымохода: тонкая струя, выше её ломает ветер. */
export function createSmoke(kit: Real, i: number) {
  const p = YURTS[i]!
  const m = kit.make(
    CARD,
    /* glsl */ `varying vec3 vW; varying vec2 vU; uniform float uSeed;
    void main(){
      float h = clamp(1. - vU.y, 0., 1.), t = uTime*.16 + uSeed;
      float lean = pow(h, 1.5)*.62, x = vU.x - .12 - lean - (fbm(vec2(h*2.6 - t*1.7, uSeed)) - .5)*.30*h;
      float w = .010 + .15*pow(h, 1.15);
      float body = exp(-x*x/(w*w));
      float n = fbm(vec2(x/w*.8 + 3., h*5.5 - t*5.2) + fbm(vec2(h*7. - t*4., x*9.))*1.4);
      float a = body*smoothstep(.16, .86, n + .32*(1.-h))*smoothstep(0., .02, h)*pow(1.-h, 1.35)*.46;
      vec3 d = normalize(vW - cameraPosition); float back = pow(max(dot(d, uSun), 0.), 6.);
      vec3 c = uAmb*.66 + mix(vec3(dot(uLight, vec3(.3,.6,.1))), uLight, .45)*(.07 + .30*back)*mix(.5, 1., n);
      gl_FragColor = vec4(air(c, vW, 1.)*a, a);
    }`,
    { uSeed: { value: i * 5.3 } },
  )
  const mesh = new Mesh(new PlaneGeometry(1, 1), m)
  mesh.scale.set(8, 9, 1)
  mesh.position.set(p.x - 0.15 + 4 * 0.76, groundAt(p.x, p.z) + 3.05 + 4.5, p.z)
  mesh.frustumCulled = false
  return mesh
}

/** Туман в низинах: широкие полосы без видимого края. */
export function createMist(kit: Real, z: number, h: number, power: number) {
  const m = kit.make(
    CARD,
    /* glsl */ `varying vec3 vW; varying vec2 vU; uniform float uPow;
    void main(){
      float h = 1. - vU.y;
      float n = fbm(vec2(vW.x*.03 + uTime*.018, h*1.6 + vW.z)), n2 = fbm(vec2(vW.x*.07 - uTime*.011, h*3.));
      float a = smoothstep(.0, .12, h)*(1. - smoothstep(.10 + .55*n, .45 + .55*n, h))*(.35 + .9*n*n2*2.)*uPow*uMist;
      vec3 d = normalize(vW - cameraPosition);
      gl_FragColor = vec4(hazeAt(d)*.86*a, a);
    }`,
    { uPow: { value: power } },
  )
  const mesh = new Mesh(new PlaneGeometry(1, 1), m)
  const w = -z * 3 + 60
  mesh.scale.set(w, h, 1)
  mesh.position.set(0, h / 2 - 1, z)
  mesh.frustumCulled = false
  return mesh
}
