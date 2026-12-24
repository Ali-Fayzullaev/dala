import { FIELD } from '../terrain'

const f = (v: number) => v.toFixed(3)

/** Общий GLSL: шум, земля, ветер, небо и воздух. Подключается в каждый материал. */
export const COMMON = /* glsl */ `
uniform float uTime, uGlow, uHaze, uMist, uMistH, uLit, uCloud, uNight, uDisc, uPx;
uniform vec3 uSun, uTop, uMid, uLow, uLight, uAmb;
uniform vec4 uPtr, uFire;
uniform sampler2D uGround;

float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float h11(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
vec3 h33(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float vn(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y);
}
const mat2 ROT = mat2(.8, .6, -.6, .8);
float fbm(vec2 p){ float s = 0., a = .5; for(int i=0;i<4;i++){ s += a*vn(p); p = ROT*p*2.03 + 7.1; a *= .5; } return s/.9375; }
float fbm2(vec2 p){ return vn(p)*.67 + vn(ROT*p*2.1+3.7)*.33; }
float tri(float x){ return abs(fract(x)*2.-1.); }

/* земля из текстуры: высота, наклон по x, наклон по z, густота травы */
vec4 land(vec2 q){ return textureLod(uGround, (q - vec2(${f(FIELD.x)}, ${f(FIELD.z)})) / vec2(${f(FIELD.w)}, ${f(FIELD.d)}), 0.); }
float ground(vec2 q){ return land(q).x; }
vec3 slopeN(vec4 g){ return normalize(vec3(-g.y, 1., -g.z)); }

/* порывы ветра: одна карта на весь мир */
const vec2 WIND = vec2(.86, .51);
float gust(vec2 q){
  float u = dot(q, WIND) - uTime*4.6, v = dot(q, vec2(-WIND.y, WIND.x));
  float n = vn(vec2(u*.05, v*.024)) * .66 + vn(vec2(u*.15, v*.055)+9.) * .34;
  return smoothstep(.34, .78, n);
}

/* тени облаков: крупные пятна плывут по долине и по склонам гор */
float cloudShade(vec2 q){
  vec2 s = q*.0105 + vec2(uTime*.016, uTime*.006) + 5.;
  float c = vn(s)*.72 + vn(s*2.6+7.)*.28;
  return mix(1., smoothstep(.40, .56, c), uCloud);
}
/* где уже лежит солнце: на рассвете полосы лучей, днём пятна между облаками */
float sunMask(vec2 q){
  vec2 s = normalize(uSun.xz);
  float a = dot(q, vec2(-s.y, s.x)), b = dot(q, s);
  float n = vn(vec2(a*.034, b*.005)+3.)*.62 + vn(vec2(a*.085, b*.011)+11.)*.38;
  float k = uLit*1.3 - .12;
  return smoothstep(n-.13, n+.13, k) * mix(.16, 1., cloudShade(q));
}

vec3 airColor(vec3 d){
  float s = max(dot(d, uSun), 0.)*uDisc;
  vec2 dh = normalize(d.xz + 1e-5), sh = normalize(uSun.xz);
  float toward = mix(.35, .5 + .5*dot(dh, sh), uDisc);
  vec3 cold = mix(uLow, uMid, .78);
  vec3 c = mix(cold, uLow, pow(toward, 5.));
  c = mix(c, uMid, smoothstep(.1, .42, d.y)*.7);
  c += uLight * uGlow * (pow(s, 14.)*.10 + pow(s, 90.)*.16);
  return c;
}

/* воздух: дымка по расстоянию и туман в низинах */
vec3 air(vec3 col, vec3 w, float mul){
  col = clamp(col, 0., 40.); /* один битый пиксель через свечение погасил бы весь кадр */
  vec3 r = w - cameraPosition; float d = length(r); r /= d;
  float haze = 1. - exp(-pow(d * uHaze / 2100., 1.15) * mul);
  float n = fbm2(w.xz*.006 + vec2(uTime*.012, uTime*.004)) - .5;
  float y = w.y + 9. - n * 26.;
  float foot = exp(-max(y, 0.) / (20. * uMistH)) * (1. - exp(-max(d-70., 0.) / 330.));
  float f = 1. - (1. - haze) * (1. - foot * uMist * .94);
  /* тонкая дымка холодная, густая берёт цвет неба: иначе тёмная земля буреет */
  vec3 thin = mix(uMid, uTop, .42)*.80;
  return mix(col, mix(thin, airColor(r), smoothstep(.16, .78, f)), f);
}

float rimLight(vec3 n, vec3 r, float e){ return pow(clamp(1. - abs(dot(n, r)), 0., 1.), e); }

/* тёплый свет костра */
vec3 fireLight(vec3 w, vec3 n){
  vec3 l = uFire.xyz - w; float d2 = dot(l, l);
  return vec3(2.65, 1.10, .40) * uFire.w * (.35 + .65*max(dot(n, l)/sqrt(d2 + .01), 0.)) / (1. + d2*.24);
}

/* общий свет: тень цвета неба и две мягкие ступени */
vec3 shade(vec3 alb, vec3 n, float mask, vec3 w){
  float d = dot(n, uSun)*.5 + .5;
  float k = smoothstep(.40, .56, d)*.5 + smoothstep(.60, .82, d)*.5;
  return alb * (uAmb * (.62 + .38*n.y) + uLight * k * mask + fireLight(w, n));
}
`

/** Цвет земли: его же берут корни травы, поэтому граница не видна. */
export const GROUND_COLOR = /* glsl */ `
/* четыре травы пятнами: ковыль, зелёная осока, сизая полынь, сухой типчак */
vec3 groundAlbedo(vec2 q, vec4 g){
  float a = fbm2(q*.026 + 2.), b = fbm2(q*.061 + 14.), c = vn(q*.17 + 31.), e = fbm2(q*.041 + 57.);
  float ragged = (c-.5)*.16;
  vec3 col = mix(vec3(.260,.205,.092), vec3(.082,.122,.045), smoothstep(.42,.58,a + ragged));
  col = mix(col, vec3(.185,.215,.165), smoothstep(.58,.68,e + ragged)*.85);
  col = mix(col, vec3(.40,.275,.110), smoothstep(.57,.68,b - ragged)*.85);
  col *= .80 + .4*c;
  vec3 sand = mix(vec3(.205,.160,.110), vec3(.30,.245,.165), vn(q*.9));
  return mix(sand, col, smoothstep(.05, .7, g.w));
}
`
