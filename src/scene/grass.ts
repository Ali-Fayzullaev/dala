import { DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Vector2, type Float32BufferAttribute, BufferAttribute } from 'three'
import type { MaterialKit } from './kit'
import type { VariantId } from './variants'

/** Лента из n отрезков: x — сторона -1..1, y — высота 0..1. */
function strip(n: number, tip: boolean) {
  const p: number[] = []
  const ix: number[] = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    if (i === n && tip) p.push(0, 1, 0)
    else p.push(-1, t, 0, 1, t, 0)
  }
  for (let i = 0; i < n; i++) {
    const a = i * 2
    if (i === n - 1 && tip) ix.push(a, a + 1, a + 2)
    else ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
  }
  const g = new InstancedBufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3) as Float32BufferAttribute)
  g.setIndex(ix)
  return g
}

function seeds(count: number, seed: number) {
  const a = new Float32Array(count * 4)
  let s = seed
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
  for (let i = 0; i < a.length; i++) a[i] = rnd()
  return new InstancedBufferAttribute(a, 4)
}

/** Общая часть: травинка стоит на своём месте в мире, а сетка едет за камерой. */
const PLACE = /* glsl */ `
attribute vec4 aSeed;
uniform vec2 uC; uniform vec4 uR; /* сторона, ближний край, дальний край, доля */
vec2 place(out float keep, out float dist){
  float L = uR.x;
  vec2 p = uC + (fract(aSeed.xy - uC/L + .5) - .5)*L;
  dist = length(p - cameraPosition.xz);
  float e = max(abs(p.x-uC.x), abs(p.y-uC.y))/(L*.5);
  keep = 1. - smoothstep(.80, 1., e);
  keep *= smoothstep(uR.y*.55, uR.y + .001, dist);
  return p;
}
vec2 push(vec2 p, float rad, out float f){
  vec2 d = p - uPtr.xy; float l = length(d);
  f = uPtr.w * exp(-l*l/(rad*rad));
  return d/(l+.05)*f;
}
`

const BLADE_VERT = /* glsl */ `${PLACE}
uniform vec3 uB; /* высота, ширина, расширение с расстоянием */
varying vec3 vW; varying vec3 vN; varying vec4 vI; /* t, порыв, случай, сторона */ varying vec2 vR; varying float vM;
void main(){
  float keep, dist; vec2 p = place(keep, dist);
  float t = position.y, sd = position.x;
  vec2 q = p;
  float big = fbm2(p*.055 + 14.), small = vn(p*.55);
  float gs = gust(p);
  float h = uB.x * (.50 + .62*aSeed.z) * (.60 + .75*small) * (.72 + .62*big);
  float ang = aSeed.w*6.2832;
  vec2 rd = vec2(cos(ang), sin(ang));
  float f; vec2 ps = push(p, 1.5, f);
  float fl = sin(uTime*(2.3+aSeed.z*1.8) + aSeed.w*30. + p.x*.8)*.07;
#if V == 1
  vec2 lean = rd*(.08+.24*aSeed.z*aSeed.z) + WIND*(.16 + .80*gs + fl);
#elif V == 2
  vec2 lean = rd*(.08+.26*aSeed.z) + WIND*(.10 + .55*gs + fl*.6);
#else
  vec2 lean = rd*(.12+.22*aSeed.z) + WIND*(.18 + .85*gs + fl*1.3);
#endif
  lean += ps*1.9;
  h *= keep*(1. - .35*f);
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec2 sdv = normalize(mix(vec2(-rd.y, rd.x), normalize(right.xz), .62));
  float w = uB.y*(.65+.7*aSeed.x)*(1. + dist*uB.z)*keep;
#if V == 2
  float prof = sin(3.1416*pow(t*.93+.07, .62))*.92 + .12*(1.-t);
#else
  float prof = pow(1.-t, .62)*(.62+.38*smoothstep(0.,.25,t));
#endif
  float bend = t*t*(1.+.25*t);
  float l2 = min(dot(lean,lean), 1.6);
  float gy = ground(p);
  vec3 P;
  P.xz = p + lean*h*bend*.8 + sdv*sd*w*prof;
  P.y = gy - .03 + h*(t - .26*l2*bend);
  vW = P;
  vec3 gn = groundN(p);
  vN = normalize(gn*1.1 + vec3(sdv.x*sd, 0., sdv.y*sd)*.55 + vec3(lean.x, 0., lean.y)*.5*t);
  vI = vec4(t, gs, aSeed.z, sd);
  vR = p; vM = sunMask(p);
  gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.);
}`

const BLADE_FRAG = /* glsl */ `
varying vec3 vW; varying vec3 vN; varying vec4 vI; varying vec2 vR; varying float vM;
void main(){
  float t = vI.x, g = vI.y, r = vI.z;
  vec3 V_ = vW - cameraPosition; float d = length(V_); V_ /= d;
  vec3 alb = groundAlbedo(vR);
  float back = pow(max(dot(normalize(V_*vec3(1.,.35,1.)), uSun), 0.), 5.);
  vec3 col;
#if V == 1
  alb = mix(alb, vec3(.34,.27,.10), step(.88, r)*.55);
  alb *= mix(.13, 1.26, smoothstep(.08, .98, t)) * mix(.80, 1.2, r) * mix(.84, 1.24, g);
  col = shade(alb, normalize(vN), vM);
  col += alb*uLight*back*vM*t*t*(.7 + .8*g);
#elif V == 2
  /* три ровных тона и светлая половина листа */
  /* вдали листья сливаются в ровное пятно, рисунок держит только ветер */
  float far_ = smoothstep(9., 62., d);
  float k = mix(t*.95 + (r-.5)*.30, .55, far_) + (g-.5)*mix(.42, .62, far_);
  float w = max(fwidth(k), .01);
  float s1 = smoothstep(.34-w, .34+w, k), s2 = smoothstep(.74-w, .74+w, k);
  float half_ = smoothstep(-.06, .06, vI.w);
  vec3 dk = alb*vec3(.44,.50,.74), md = alb*.95, lt = alb*1.5 + vec3(.05,.035,0.);
  dk = mix(dk, md*.80, far_); lt = mix(lt, md*1.16, far_);
  half_ = mix(half_, .6, far_);
  alb = mix(mix(dk, md, s1), lt, s2*mix(.45, 1., half_));
  float lit = vM*mix(.62, 1., half_);
  col = alb*(uAmb*.95 + uLight*lit*.72);
  col += alb*uLight*back*s2*vM*1.3;
#else
  alb = mix(alb, vec3(.46,.36,.18), smoothstep(.35,1.,t)*.5);
  alb *= mix(mix(.24, .78, smoothstep(12., 70., d)), mix(1.18, 1.02, smoothstep(12., 70., d)), smoothstep(0., .9, t)) * mix(.8, 1.22, r) * mix(.88, 1.2, g);
  col = shade(alb, normalize(vN), vM);
  col += alb*uLight*back*vM*t*(2.6 + 1.6*g);
#endif
  /* кромка стебля ловит солнце */
  gl_FragColor = vec4(air(col, vW, 1.), 1.);
}`

/* ---------- метёлки ковыля ---------- */
const PLUME_VERT = /* glsl */ `${PLACE}
uniform vec3 uB;
varying vec3 vW; varying vec4 vI; varying float vM; varying float vK;
void main(){
  float keep, dist; vec2 p = place(keep, dist);
  float t = position.y, sd = position.x;
  float patch_ = smoothstep(.40, .60, fbm2(p*.045 + 40.));
  keep *= step(aSeed.z, .16 + .84*patch_);
  float gs = gust(p);
  float ang = aSeed.w*6.2832; vec2 rd = vec2(cos(ang), sin(ang));
  float f; vec2 ps = push(p, 1.6, f);
  float h = uB.x*(.70+.55*fract(aSeed.z*7.3));
  float fl = sin(uTime*(1.7+aSeed.x*1.4) + aSeed.w*40.)*.09;
  vec2 lean = rd*.20 + WIND*(.34 + .95*gs + fl) + ps*1.7;
  /* стебель почти прямой, длинная метёлка ложится по ветру */
  float tail = max(t-.42, 0.)/.58, ll = min(length(lean), 1.3);
  vec2 off = lean*h*(.26*t + .92*t*t*t);
  float y = h*(1.04*t - .40*ll*t*t*t);
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  /* сторона ленты поперёк хода метёлки на экране */
  vec2 dirS = vec2(dot(vec3(lean.x,0.,lean.y), right)*(.26 + 2.76*t*t), 1.04 - 1.2*ll*t*t);
  vec2 perp = normalize(vec2(-dirS.y, dirS.x));
  float w = mix(.0022, uB.y*sin(3.1416*pow(clamp(tail,0.,1.), .72)*.96+.06), step(.001, tail))*(1.+dist*uB.z);
  vec3 P = vec3(p.x + off.x, ground(p) + y, p.y + off.y);
  P += (right*perp.x + up*perp.y)*sd*w;
  P = mix(vec3(p.x, ground(p)-.2, p.y), P, step(.02, keep));
  vW = P; vI = vec4(t, gs, fract(aSeed.x*17.), sd); vM = sunMask(p); vK = keep*smoothstep(.35, 1.1, dist);
  gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.);
}`

const PLUME_FRAG = /* glsl */ `
varying vec3 vW; varying vec4 vI; varying float vM; varying float vK;
void main(){
  float t = vI.x, sd = vI.w, tail = max(t-.42, 0.)/.58;
  vec3 V_ = vW - cameraPosition; float d = length(V_); V_ /= d;
  float hair = vn(vec2((tail*22. - abs(sd)*5.5), vI.z*40. + sign(sd)*3.));
  float soft = 1. - abs(sd);
  float stemA = .8*(1. - smoothstep(1.6, 5., d));
  float a = tail > 0. ? pow(soft, 1.25)*mix(.35 + .9*hair, .85, smoothstep(6., 22., d))*smoothstep(0.,.10,tail)*(1.-smoothstep(.82,1.,tail)) : stemA;
  float back = pow(max(dot(V_, uSun), 0.), 5.);
  vec3 alb = mix(vec3(.30,.25,.14), vec3(.80,.72,.58), smoothstep(.36,.5,t));
  vec3 col = alb*(uAmb*.62 + uLight*vM*(.36 + 1.25*back*(.5+.7*soft)));
  gl_FragColor = vec4(air(col, vW, 1.), clamp(a*vK, 0., 1.)*mix(.92, .5, smoothstep(14., 80., d)));
}`

/* ---------- цветы ---------- */
const FLOWER_VERT = /* glsl */ `${PLACE}
uniform vec3 uB;
varying vec3 vW; varying vec4 vI; varying vec2 vU; varying float vM;
void main(){
  float keep, dist; vec2 p = place(keep, dist);
  float field = vn(p*.052 + 70.)*.65 + vn(p*.17 + 20.)*.35;
  keep *= step(aSeed.z, smoothstep(.46, .72, field));
  float gs = gust(p); float f; vec2 ps = push(p, 1.4, f);
  float fl = sin(uTime*(1.9+aSeed.x*1.5) + aSeed.w*40.)*.05;
  vec2 lean = WIND*(.05+.36*gs+fl) + ps*1.2 + (vec2(aSeed.w, aSeed.x)-.5)*.3;
  float h = uB.x*(.72+.5*aSeed.x)*(1.-.3*f);
  float s = uB.y*(.7+.6*aSeed.w)*(1.+dist*uB.z);
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  float t = position.y;
  vec3 P;
#if V == 2
  P = vec3(p.x, ground(p)-.02, p.y) + vec3(lean.x, 0., lean.y)*h*t*t*.7;
  P.y += h*t; P += right*position.x*s*keep;
  P.y -= (1.-step(.02,keep))*3.;
#else
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  P = vec3(p.x + lean.x*h*.7, ground(p) + h, p.y + lean.y*h*.7);
  P += (right*position.x + up*(t*2.-1.)*(.42+.42*aSeed.z*2.2))*s*keep;
#endif
  vW = P; vU = vec2(position.x, t); vI = vec4(fract(aSeed.x*31.7), gs, aSeed.w, field); vM = sunMask(p);
  gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.);
}`

const FLOWER_FRAG = /* glsl */ `
varying vec3 vW; varying vec4 vI; varying vec2 vU; varying float vM;
void main(){
  vec3 V_ = normalize(vW - cameraPosition);
  float back = pow(max(dot(V_, uSun), 0.), 4.);
  vec3 alb;
#if V == 2
  /* дикий тюльпан: стебель, два листа, чашечка в три лепестка */
  float x = vU.x, y = vU.y;
  float c = (y-.70)/.30;
  float cupW = .60*pow(max(sin(3.1416*clamp(c*.70+.05,0.,1.)),0.), .62);
  float teeth = .70 + .30*pow(1.-abs(fract((x/.60)*1.5+.5)*2.-1.), .8);
  bool cup = c > 0. && abs(x) < cupW && c < teeth;
  float bow = .07*sin(y*3.);
  bool stem = y < .72 && abs(x - bow*0.) < .055;
  float ly = y/.52; float lx = .52*sin(ly*1.9)*sign(x);
  bool leaf = ly < 1. && abs(x - lx*.72) < .17*sin(3.1416*pow(clamp(ly,0.,1.),.7));
  if(!(cup || stem || leaf)) discard;
  float mid = step(abs(x), cupW*.46);
  vec3 red = mix(vec3(.52,.050,.035), vec3(.66,.17,.035), step(.66, vI.x));
  alb = cup ? mix(red*.62, red*1.12, mid) : vec3(.07,.15,.10)*(x>0.?1.35:.9);
  vec3 col = alb*(uAmb*.95 + uLight*vM*(cup ? .78+1.3*back : .55));
#else
  vec2 u = vec2(vU.x, vU.y*2.-1.);
  float a = atan(u.y, u.x), l = length(u);
  /* венчик из мазков-лепестков, у мелких вдали просто пятно */
  float petals = pow(abs(cos(a*2.5 + vI.z*20.)), .55);
  float edge = mix(.42, .92, petals) * (.86 + .2*vn(vec2(a*2., vI.x*30.)));
  if(l > edge) discard;
  float k = vI.x;
  alb = k < .42 ? vec3(.78,.72,.60) : k < .66 ? vec3(.74,.47,.10) : k < .88 ? vec3(.44,.33,.60) : vec3(.70,.25,.17);
  alb *= .66 + .46*smoothstep(-.8,.7,u.y);
  alb = mix(alb, k < .42 ? vec3(.62,.36,.05) : alb*.42, 1.-smoothstep(.20,.27,l));
  vec3 col = alb*(uAmb*.85 + uLight*vM*(.5+.9*back));
#endif
  gl_FragColor = vec4(air(col, vW, 1.), 1.);
}`

/* ---------- пух и пыльца ---------- */
const MOTE_VERT = /* glsl */ `
attribute vec4 aSeed; uniform vec2 uC; uniform vec3 uB; varying vec2 vU; varying float vA; varying vec3 vW;
void main(){
  float L = 15.;
  vec2 s = aSeed.xy + (WIND*uTime*(.35+.5*aSeed.w) + vec2(sin(uTime*.4+aSeed.z*40.), cos(uTime*.33+aSeed.w*40.))*.5)/L;
  vec2 p = uC + (fract(s - uC/L + .5) - .5)*L;
  float y = ground(p) + .25 + 3.1*fract(aSeed.z*5.7) + .35*sin(uTime*.6+aSeed.w*50.);
  vec3 c = vec3(p.x, y, p.y);
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float d = distance(c, cameraPosition);
  float e = max(abs(p.x-uC.x), abs(p.y-uC.y))/(L*.5);
  vA = (1.-smoothstep(.7,1.,e))*smoothstep(.5,1.6,d)*sunMask(p);
  vU = vec2(position.x, position.y*2.-1.); vW = c;
  c += (right*vU.x + up*vU.y)*uB.x*(.5+aSeed.w);
  gl_Position = projectionMatrix * viewMatrix * vec4(c, 1.);
}`
const MOTE_FRAG = /* glsl */ `
varying vec2 vU; varying float vA; varying vec3 vW;
void main(){
  float l = length(vU);
#if V == 3
  float a = atan(vU.y, vU.x);
  float ray = .35 + .65*pow(abs(sin(a*4.5)), 6.);
  float s = exp(-l*l*26.) + .42*ray*(1.-smoothstep(.1,.95,l));
#else
  float s = smoothstep(1., .1, l)*.8;
#endif
  float b = pow(max(dot(normalize(vW-cameraPosition), uSun),0.), 3.);
  gl_FragColor = vec4(uLight*(.45+1.5*b), s*vA*.75);
}`

type Ring = { count: number; size: number; near: number; h: number; w: number; grow: number; seg: number }
type Plan = { rings: Ring[]; flowers?: { count: number; size: number; h: number; s: number; grow: number }[]; plumes?: Ring[]; motes: { count: number; s: number } }

const PLANS: Record<VariantId, Plan> = {
  1: {
    rings: [
      { count: 64000, size: 24, near: 0, h: 0.6, w: 0.0165, grow: 0.04, seg: 5 },
      { count: 62000, size: 84, near: 7, h: 0.72, w: 0.03, grow: 0.022, seg: 3 },
      { count: 60000, size: 300, near: 26, h: 0.9, w: 0.1, grow: 0.013, seg: 2 },
    ],
    flowers: [
      { count: 5600, size: 26, h: 0.62, s: 0.034, grow: 0.018 },
      { count: 14000, size: 110, h: 0.7, s: 0.046, grow: 0.018 },
    ],
    motes: { count: 70, s: 0.005 },
  },
  2: {
    rings: [
      { count: 21000, size: 26, near: 0, h: 0.72, w: 0.034, grow: 0.03, seg: 6 },
      { count: 26000, size: 92, near: 8, h: 0.92, w: 0.075, grow: 0.018, seg: 4 },
      { count: 60000, size: 320, near: 28, h: 0.85, w: 0.13, grow: 0.011, seg: 2 },
    ],
    flowers: [
      { count: 1700, size: 26, h: 0.84, s: 0.09, grow: 0.0 },
      { count: 6500, size: 110, h: 0.95, s: 0.125, grow: 0.006 },
    ],
    motes: { count: 0, s: 0 },
  },
  3: {
    rings: [
      { count: 64000, size: 22, near: 0, h: 0.48, w: 0.0068, grow: 0.09, seg: 5 },
      { count: 66000, size: 80, near: 6, h: 0.56, w: 0.02, grow: 0.028, seg: 3 },
      { count: 70000, size: 300, near: 24, h: 0.62, w: 0.07, grow: 0.013, seg: 2 },
    ],
    plumes: [
      { count: 5200, size: 22, near: 0, h: 0.98, w: 0.03, grow: 0.015, seg: 12 },
      { count: 15000, size: 84, near: 7, h: 1.02, w: 0.042, grow: 0.022, seg: 7 },
      { count: 13000, size: 260, near: 28, h: 1.0, w: 0.075, grow: 0.012, seg: 4 },
    ],
    motes: { count: 220, s: 0.016 },
  },
}

export function createGrass(kit: MaterialKit, density: number) {
  const plan = PLANS[kit.variant.id]
  const root = new Group()
  const geos: InstancedBufferGeometry[] = []
  const followers: { c: Vector2; ahead: number }[] = []

  const add = (g: InstancedBufferGeometry, count: number, seed: number, o: { v: string; f: string; r: number[]; b: number[]; ahead: number; order: number; soft?: boolean }) => {
    const n = Math.round(count * density)
    g.setAttribute('aSeed', seeds(n, seed))
    g.instanceCount = n
    geos.push(g)
    const c = new Vector2()
    followers.push({ c, ahead: o.ahead })
    const m = kit.make({
      vertexShader: o.v,
      fragmentShader: o.f,
      side: DoubleSide,
      transparent: !!o.soft,
      depthWrite: !o.soft,
      uniforms: { uC: { value: c }, uR: { value: o.r }, uB: { value: o.b } },
    })
    m.forceSinglePass = true
    const mesh = new Mesh(g, m)
    mesh.frustumCulled = false
    mesh.renderOrder = o.order
    root.add(mesh)
  }

  plan.rings.forEach((r, i) =>
    add(strip(r.seg, true), r.count, 11 + i, { v: BLADE_VERT, f: BLADE_FRAG, r: [r.size, r.near, 0, 1], b: [r.h, r.w, r.grow], ahead: r.size * 0.4, order: i - 10 }),
  )
  plan.flowers?.forEach((r, i) =>
    add(strip(1, false), r.count, 101 + i, { v: FLOWER_VERT, f: FLOWER_FRAG, r: [r.size, i ? 10 : 0, 0, 1], b: [r.h, r.s, r.grow], ahead: r.size * 0.4, order: i - 5 }),
  )
  plan.plumes?.forEach((r, i) =>
    add(strip(r.seg, false), r.count, 201 + i, { v: PLUME_VERT, f: PLUME_FRAG, r: [r.size, r.near, 0, 1], b: [r.h, r.w, r.grow], ahead: r.size * 0.4, order: 300 - i, soft: true }),
  )
  if (plan.motes.count)
    add(strip(1, false), plan.motes.count, 301, { v: MOTE_VERT, f: MOTE_FRAG, r: [1, 0, 0, 1], b: [plan.motes.s, 0, 0], ahead: 6, order: 400, soft: true })

  return {
    root,
    follow(x: number, z: number, dx: number, dz: number) {
      followers.forEach((f) => f.c.set(x + dx * f.ahead, z + dz * f.ahead))
    },
    dispose: () => geos.forEach((g) => g.dispose()),
  }
}
