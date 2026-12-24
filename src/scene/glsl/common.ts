/** Общий GLSL: шум, рельеф, ветер, небо и воздух. Подключается в каждый материал. */
export const COMMON = /* glsl */ `
uniform float uTime, uGlow, uHaze, uMist, uMistH, uLit;
uniform vec3 uSun, uTop, uMid, uLow, uLight, uAmb;
uniform vec4 uPtr;
uniform float uTer[5];

float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float h11(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float vn(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y);
}
const mat2 ROT = mat2(.8, .6, -.6, .8);
float fbm(vec2 p){ float s = 0., a = .5; for(int i=0;i<4;i++){ s += a*vn(p); p = ROT*p*2.03 + 7.1; a *= .5; } return s/.9375; }
float fbm2(vec2 p){ return vn(p)*.67 + vn(ROT*p*2.1+3.7)*.33; }
float tri(float x){ return abs(fract(x)*2.-1.); }

/* близнец groundAt() из terrain.ts */
float ground(vec2 q){
  float x = q.x, z = q.y;
  float roll = sin(x*.019+1.3)*cos(z*.016+.4) + .55*sin(x*.037-z*.029+.5) + .25*sin(x*.083+z*.061);
  float m = x - 24.*sin(z*.012+.6);
  float side = smoothstep(34., 260., abs(m));
  float start = exp(-(z-2.)*(z-2.)/1900.);
  float crest = exp(-(z+290.)*(z+290.)/2600.) * (.78+.22*sin(x*.021+2.));
  float drop = smoothstep(300., 430., -z);
  return uTer[0]*roll + uTer[1]*side + uTer[2]*start + uTer[3]*crest - uTer[4]*drop;
}
vec3 groundN(vec2 q){
  const float e = .8;
  float h = ground(q);
  return normalize(vec3(h - ground(q+vec2(e,0)), e, h - ground(q+vec2(0,e))));
}

/* порывы ветра: одна карта на весь мир */
const vec2 WIND = vec2(.86, .51);
float gust(vec2 q){
  float u = dot(q, WIND) - uTime*4.6, v = dot(q, vec2(-WIND.y, WIND.x));
  float n = vn(vec2(u*.05, v*.024)) * .66 + vn(vec2(u*.15, v*.055)+9.) * .34;
  return smoothstep(.34, .78, n);
}

/* где уже лежит солнце: полосы лучей ползут по долине, сверху тени облаков */
float sunMask(vec2 q){
  vec2 s = normalize(uSun.xz);
  float a = dot(q, vec2(-s.y, s.x)), b = dot(q, s);
  float n = vn(vec2(a*.034, b*.005)+3.)*.62 + vn(vec2(a*.085, b*.011)+11.)*.38;
  float k = uLit*1.3 - .12;
  float m = smoothstep(n-.13, n+.13, k);
  float c = smoothstep(.36, .62, vn(q*.0085 + vec2(uTime*.012, 0.) + 5.));
  return m * mix(.42, 1., c);
}

vec3 airColor(vec3 d){
  float s = max(dot(d, uSun), 0.);
  vec2 dh = normalize(d.xz + 1e-5), sh = normalize(uSun.xz);
  float toward = .5 + .5*dot(dh, sh);
  vec3 cold = mix(uLow, uMid, .78);
  vec3 c = mix(cold, uLow, pow(toward, 5.));
  c = mix(c, uMid, smoothstep(.1, .42, d.y)*.7);
  c += uLight * uGlow * (pow(s, 14.)*.10 + pow(s, 90.)*.16);
  return c;
}

/* воздух: дымка по расстоянию и туман в низинах */
vec3 air(vec3 col, vec3 w, float mul){
  vec3 r = w - cameraPosition; float d = length(r); r /= d;
  float haze = 1. - exp(-pow(d * uHaze / HAZE_D, 1.15) * mul);
  float n = fbm2(w.xz*.006 + vec2(uTime*.012, uTime*.004)) - .5;
  float y = w.y - MIST_Y - n * MIST_H * 1.3;
  float foot = exp(-max(y, 0.) / (MIST_H * uMistH)) * (1. - exp(-max(d-70., 0.) / 330.));
  float f = 1. - (1. - haze) * (1. - foot * uMist * .94);
  /* тонкая дымка холодная, густая берёт цвет неба: иначе тёмная земля буреет */
  vec3 thin = mix(uMid, uTop, .35)*.82;
  return mix(col, mix(thin, airColor(r), smoothstep(.12, .72, f)), f);
}

/* общий свет: тень цвета неба и две мягкие ступени */
vec3 shade(vec3 alb, vec3 n, float mask){
  float d = dot(n, uSun)*.5 + .5;
  float k = smoothstep(.40, .56, d)*.5 + smoothstep(.60, .82, d)*.5;
  return alb * (uAmb * (.62 + .38*n.y) + uLight * k * mask);
}
`

/** Цвет земли: его же берут корни травы, поэтому граница не видна. */
export const GROUND_COLOR = /* glsl */ `
vec3 groundAlbedo(vec2 q){
  float a = fbm2(q*.021 + 2.), b = fbm2(q*.055 + 14.), c = vn(q*.16 + 31.);
#if V == 1
  vec3 g = mix(vec3(.085,.150,.075), vec3(.190,.235,.080), smoothstep(.3,.7,a));
  g = mix(g, vec3(.40,.30,.10), smoothstep(.54,.80,b)*.7);
  g = mix(g, vec3(.175,.165,.21), smoothstep(.62,.85,c)*.45);
#elif V == 2
  vec3 g = mix(vec3(.052,.135,.115), vec3(.115,.205,.105), smoothstep(.46,.5,a));
  g = mix(g, vec3(.30,.235,.075), smoothstep(.60,.625,b)*.8);
#else
  vec3 g = mix(vec3(.225,.180,.080), vec3(.110,.140,.062), smoothstep(.3,.72,a));
  g = mix(g, vec3(.37,.265,.115), smoothstep(.45,.8,b)*.8);
#endif
  return g;
}
`
