import { Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Vector2, type Float32BufferAttribute, BufferAttribute } from 'three'
import type { MaterialKit } from './kit'
import { WATER } from './layout'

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
varying vec3 vW; varying vec3 vN; varying vec4 vI; /* t, порыв, случай, сторона */ varying vec2 vR; varying float vM; varying vec4 vG;
void main(){
  float keep, dist; vec2 p = place(keep, dist);
  float t = position.y, sd = position.x;
  vec2 q = p;
  float big = fbm2(p*.055 + 14.), small = vn(p*.55);
  float gs = gust(p);
  vec4 g4 = land(p);
  /* у воды и на поляне трава редеет и мельчает */
  keep *= step(aSeed.x*.96 + .02, g4.w);
  float h = uB.x * (.50 + .62*aSeed.z) * (.60 + .75*small) * (.62 + .80*big) * mix(.35, 1., g4.w);
  /* у самой воды вместо травы камыш */
  float reed = smoothstep(${(WATER + 0.55).toFixed(2)}, ${(WATER + 0.15).toFixed(2)}, g4.x)*step(.05, g4.w);
  h *= 1. + 1.5*reed;
  float ang = aSeed.w*6.2832;
  vec2 rd = vec2(cos(ang), sin(ang));
  float f; vec2 ps = push(p, 1.5, f);
  float fl = sin(uTime*(2.3+aSeed.z*1.8) + aSeed.w*30. + p.x*.8)*.07;
  vec2 lean = rd*(.12+.22*aSeed.z) + WIND*(.18 + .85*gs + fl*1.3);
  lean += ps*1.9;
  h *= keep*(1. - .35*f);
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec2 sdv = normalize(mix(vec2(-rd.y, rd.x), normalize(right.xz), .62));
  float w = uB.y*(.65+.7*aSeed.x)*(1. + dist*uB.z)*keep*mix(.4, 1., smoothstep(0., .7, g4.w));
  float prof = pow(1.-t, .62)*(.62+.38*smoothstep(0.,.25,t));
  float bend = t*t*(1.+.25*t);
  float l2 = min(dot(lean,lean), 1.6);
  vec3 P;
  P.xz = p + lean*h*bend*.8 + sdv*sd*w*prof;
  P.y = g4.x - .03 + h*(t - .26*l2*bend);
  vW = P;
  vec3 gn = slopeN(g4);
  vN = normalize(gn*1.1 + vec3(sdv.x*sd, 0., sdv.y*sd)*.55 + vec3(lean.x, 0., lean.y)*.5*t);
  vI = vec4(t, gs, aSeed.z, sd);
  vR = p; vM = sunMask(p);
  vG = g4;
  gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.);
}`

const BLADE_FRAG = /* glsl */ `
varying vec3 vW; varying vec3 vN; varying vec4 vI; varying vec2 vR; varying float vM; varying vec4 vG;
void main(){
  float t = vI.x, g = vI.y, r = vI.z;
  vec3 V_ = vW - cameraPosition; float d = length(V_); V_ /= d;
  vec3 alb = groundAlbedo(vR, vG);
  float back = pow(max(dot(normalize(V_*vec3(1.,.35,1.)), uSun), 0.), 5.)*uDisc;
  alb = mix(alb, alb*1.25 + vec3(.075,.052,.012), smoothstep(.35,1.,t)*.7);
  float far_ = smoothstep(9., 70., d);
  alb *= mix(mix(.17, .78, far_), mix(1.16, 1.02, far_), smoothstep(0., .92, t)) * mix(.76, 1.24, r) * mix(.88, 1.2, g);
  /* ближний план темнее: взгляд уходит в глубину кадра */
  float near_ = mix(.50, 1., smoothstep(1.2, 15., d));
  vec3 col = shade(alb, normalize(vN), vM, vW)*near_;
  col += alb*uLight*back*vM*t*(1.9 + 1.5*g)*mix(.7, 1., near_);
  /* огонь просвечивает стебли */
  col += alb*fireLight(vW, vec3(0.,1.,0.))*t*.9;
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
  vec4 g4 = land(p);
  keep *= step(aSeed.y*.5 + .46, g4.w);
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
  vec3 P = vec3(p.x + off.x, g4.x + y, p.y + off.y);
  P += (right*perp.x + up*perp.y)*sd*w;
  P = mix(vec3(p.x, g4.x-.2, p.y), P, step(.02, keep));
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
  float back = pow(max(dot(V_, uSun), 0.), 5.)*uDisc;
  vec3 alb = mix(vec3(.30,.25,.14), vec3(.80,.72,.58), smoothstep(.36,.5,t));
  vec3 col = alb*(uAmb*.62 + uLight*vM*(.30 + 1.05*back*(.5+.7*soft)) + fireLight(vW, vec3(0.,1.,0.))*.6)*mix(.62, 1., smoothstep(1., 10., d));
  gl_FragColor = vec4(air(col, vW, 1.), clamp(a*vK, 0., 1.)*mix(.92, .5, smoothstep(14., 80., d)));
}`

/* ---------- дикие тюльпаны: редкий красный акцент ---------- */
const TULIP_VERT = /* glsl */ `${PLACE}
uniform vec3 uB;
varying vec3 vW; varying vec2 vI; varying vec2 vU; varying float vM;
void main(){
  float keep, dist; vec2 p = place(keep, dist);
  vec4 g4 = land(p);
  /* растут семейками, между ними только ковыль */
  float field = vn(p*.085 + 70.)*.62 + vn(p*.31 + 20.)*.38;
  keep *= step(aSeed.z, smoothstep(.66, .86, field)*.8) * step(.8, g4.w) * smoothstep(2.2, 3.2, dist);
  float gs = gust(p); float f; vec2 ps = push(p, 1.4, f);
  float fl = sin(uTime*(1.9+aSeed.x*1.5) + aSeed.w*40.)*.05;
  vec2 lean = WIND*(.05+.36*gs+fl) + ps*1.2 + (vec2(aSeed.w, aSeed.x)-.5)*.3;
  float h = uB.x*(.72+.5*aSeed.x)*(1.-.3*f);
  float s = uB.y*(.75+.5*aSeed.w)*(1.+dist*uB.z);
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  float t = position.y;
  vec3 P = vec3(p.x, g4.x-.02, p.y) + vec3(lean.x, 0., lean.y)*h*t*t*.7;
  P.y += h*t; P += right*position.x*s*keep;
  P.y -= (1.-step(.02,keep))*3.;
  vW = P; vU = vec2(position.x, t); vI = vec2(fract(aSeed.x*31.7), keep); vM = sunMask(p);
  gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.);
}`

const TULIP_FRAG = /* glsl */ `
varying vec3 vW; varying vec2 vI; varying vec2 vU; varying float vM;
void main(){
  vec3 V_ = normalize(vW - cameraPosition);
  float back = pow(max(dot(V_, uSun), 0.), 4.)*uDisc;
  /* стебель, два листа, чашечка в три лепестка */
  float x = vU.x, y = vU.y, c = (y-.74)/.26;
  float cupW = .62*pow(max(sin(3.1416*clamp(c*.66+.06,0.,1.)),0.), .62);
  float teeth = .72 + .28*pow(1.-abs(fract((x/.62)*1.5+.5)*2.-1.), .7);
  bool cup = c > 0. && abs(x) < cupW && c < teeth;
  bool stem = y < .76 && abs(x) < .05;
  float ly = y/.46, lx = .52*sin(ly*1.9)*sign(x);
  bool leaf = ly < 1. && abs(x - lx*.72) < .15*sin(3.1416*pow(clamp(ly,0.,1.),.7));
  if(!(cup || stem || leaf)) discard;
  float mid = smoothstep(cupW*.62, cupW*.30, abs(x));
  vec3 red = mix(vec3(.60,.030,.022), vec3(.70,.095,.022), vI.x);
  vec3 alb = cup ? red*mix(.55, 1.08, mid)*mix(.72, 1.1, c) : vec3(.075,.135,.065)*(x>0.?1.3:.85);
  vec3 col = alb*(uAmb*.9 + uLight*vM*(cup ? .72+2.1*back : .5+.4*back) + fireLight(vW, vec3(0.,1.,0.)));
  gl_FragColor = vec4(air(col, vW, 1.), 1.);
}`

/* ---------- пух и пыльца ---------- */
const MOTE_VERT = /* glsl */ `
attribute vec4 aSeed; uniform vec2 uC; uniform vec3 uB; varying vec2 vU; varying float vA; varying vec3 vW;
void main(){
  float L = 15.;
  vec2 s = aSeed.xy + (WIND*uTime*(.35+.5*aSeed.w) + vec2(sin(uTime*.4+aSeed.z*40.), cos(uTime*.33+aSeed.w*40.))*.5)/L;
  vec2 p = uC + (fract(s - uC/L + .5) - .5)*L;
  vec4 g4 = land(p); float y = g4.x + .25 + 3.1*fract(aSeed.z*5.7) + .35*sin(uTime*.6+aSeed.w*50.);
  vec3 c = vec3(p.x, y, p.y);
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float d = distance(c, cameraPosition);
  float e = max(abs(p.x-uC.x), abs(p.y-uC.y))/(L*.5);
  vA = (1.-smoothstep(.7,1.,e))*smoothstep(.5,1.6,d)*sunMask(p)*uDisc;
  vU = vec2(position.x, position.y*2.-1.); vW = c;
  c += (right*vU.x + up*vU.y)*uB.x*(.5+aSeed.w);
  gl_Position = projectionMatrix * viewMatrix * vec4(c, 1.);
}`
const MOTE_FRAG = /* glsl */ `
varying vec2 vU; varying float vA; varying vec3 vW;
void main(){
  float l = length(vU);
  float a = atan(vU.y, vU.x);
  float ray = .35 + .65*pow(abs(sin(a*4.5)), 6.);
  float s = exp(-l*l*26.) + .42*ray*(1.-smoothstep(.1,.95,l));
  float b = pow(max(dot(normalize(vW-cameraPosition), uSun),0.), 3.);
  gl_FragColor = vec4(uLight*(.45+1.5*b), s*vA*.75);
}`

type Ring = { count: number; size: number; near: number; h: number; w: number; grow: number; seg: number }
const RINGS: Ring[] = [
  { count: 64000, size: 22, near: 0, h: 0.48, w: 0.0068, grow: 0.09, seg: 5 },
  { count: 66000, size: 80, near: 6, h: 0.56, w: 0.02, grow: 0.028, seg: 3 },
  { count: 70000, size: 300, near: 24, h: 0.62, w: 0.07, grow: 0.013, seg: 2 },
]
const PLUMES: Ring[] = [
  { count: 5200, size: 22, near: 0, h: 0.98, w: 0.03, grow: 0.015, seg: 12 },
  { count: 15000, size: 84, near: 7, h: 1.02, w: 0.042, grow: 0.022, seg: 7 },
  { count: 13000, size: 260, near: 28, h: 1.0, w: 0.075, grow: 0.012, seg: 4 },
]
const TULIPS: Ring[] = [
  { count: 900, size: 26, near: 0, h: 0.6, w: 0.036, grow: 0.012, seg: 1 },
  { count: 4200, size: 110, near: 10, h: 0.64, w: 0.044, grow: 0.012, seg: 1 },
]
const MOTES = { count: 220, s: 0.016 }

export function createGrass(kit: MaterialKit, density: number) {
  const root = new Group()
  const geos: InstancedBufferGeometry[] = []
  const counts: number[] = []
  const followers: { c: Vector2; ahead: number }[] = []

  const add = (g: InstancedBufferGeometry, count: number, seed: number, o: { v: string; f: string; r: number[]; b: number[]; ahead: number; order: number; soft?: boolean }) => {
    const n = Math.round(count * density)
    g.setAttribute('aSeed', seeds(n, seed))
    g.instanceCount = n
    geos.push(g)
    counts.push(n)
    const c = new Vector2()
    followers.push({ c, ahead: o.ahead })
    const m = kit.make({
      vertexShader: o.v,
      fragmentShader: o.f,
      transparent: !!o.soft,
      depthWrite: !o.soft,
      uniforms: { uC: { value: c }, uR: { value: o.r }, uB: { value: o.b } },
    })
    const mesh = new Mesh(g, m)
    mesh.frustumCulled = false
    mesh.renderOrder = o.order
    root.add(mesh)
  }

  RINGS.forEach((r, i) =>
    add(strip(r.seg, true), r.count, 11 + i, { v: BLADE_VERT, f: BLADE_FRAG, r: [r.size, r.near, 0, 1], b: [r.h, r.w, r.grow], ahead: r.size * 0.4, order: i - 10 }),
  )
  TULIPS.forEach((r, i) =>
    add(strip(1, false), r.count, 101 + i, { v: TULIP_VERT, f: TULIP_FRAG, r: [r.size, r.near, 0, 1], b: [r.h, r.w, r.grow], ahead: r.size * 0.4, order: i - 5 }),
  )
  PLUMES.forEach((r, i) =>
    add(strip(r.seg, false), r.count, 201 + i, { v: PLUME_VERT, f: PLUME_FRAG, r: [r.size, r.near, 0, 1], b: [r.h, r.w, r.grow], ahead: r.size * 0.4, order: 300 - i, soft: true }),
  )
  add(strip(1, false), MOTES.count, 301, { v: MOTE_VERT, f: MOTE_FRAG, r: [1, 0, 0, 1], b: [MOTES.s, 0, 0], ahead: 6, order: 400, soft: true })

  return {
    root,
    follow(x: number, z: number, dx: number, dz: number) {
      followers.forEach((f) => f.c.set(x + dx * f.ahead, z + dz * f.ahead))
    },
    /** Доля травы: на слабой видеокарте её меньше. */
    thin: (k: number) => geos.forEach((g, i) => (g.instanceCount = Math.round(counts[i]! * k))),
    dispose: () => geos.forEach((g) => g.dispose()),
  }
}
