import { GROUND, LETTERS, YURT_BOX, YURTS } from './place'

const f = (v: number) => v.toFixed(3)

/** Общий GLSL кадра: небо из HDRI, воздух, ветер, тени от букв и юрт. */
export const REAL = /* glsl */ `
uniform float uTime, uLift, uMist; uniform vec3 uSun, uAmb, uLight; uniform sampler2D uSky, uShade;
${GROUND}
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for(int i=0;i<4;i++){ s += a*vn(p); p = mat2(.8,.6,-.6,.8)*p*2.03 + 7.1; a *= .5; } return s/.9375; }
vec3 toLin(vec3 c){ return mix(c/12.92, pow((c+.055)/1.055, vec3(2.4)), step(.04045, c)); }

/* небо записано логарифмом: 8 бит хватает от тени до ореола солнца */
vec3 skyAt(float az, float el, float lod){
  vec2 uv = vec2(az/2.16421 + .5, (.872665 - (el - uLift))/.925025);
  return (exp2(textureLod(uSky, clamp(uv, .002, .998), lod).rgb*6.40939) - 1.)/6.;
}
/* цвет дымки: размытое небо у горизонта в ту же сторону */
vec3 hazeAt(vec3 d){
  float az = atan(d.x, -d.z), el = max(asin(clamp(d.y, -1., 1.)), .02);
  vec3 c = skyAt(az, el + .045, 5.); float l = max(c.r, max(c.g, c.b));
  return c*min(1., 2.6/l)*vec3(1.,.95,.87);
}
/* воздух над лугом: лёгкая дымка и низкий утренний туман */
vec3 air(vec3 c, vec3 p, float k){
  vec3 v = p - cameraPosition; float d = length(v);
  float low = exp(-max(p.y, 0.)/7.);
  vec3 T = exp(-d*k*(vec3(1./9000., 1./8000., 1./6500.) + uMist*low/620.));
  return c*T + hazeAt(v/d)*(1.-T)*.80;
}
/* ветер: пологие волны бегут по траве слева направо */
float gust(vec2 q){
  float u = q.x*.92 + q.y*.38 - uTime*3.4, v = q.y*.92 - q.x*.38;
  float n = vn(vec2(u*.085, v*.035))*.68 + vn(vec2(u*.27, v*.11) + 9.)*.32;
  return smoothstep(.28, .82, n);
}
/* прямое солнце: тень букв и юрт ложится по лучу, край мягче с расстоянием */
float sunAt(vec3 p){
  float v = 1.;
  float t = (${f(LETTERS.z)} - p.z)/uSun.z;
  if(t > 0.){
    vec3 h = p + uSun*t; vec2 uv = vec2((h.x - ${f(LETTERS.x0)})/${f(LETTERS.x1 - LETTERS.x0)}, (${f(LETTERS.y1)} - h.y + .8)/${f(LETTERS.y1 - LETTERS.y0)});
    if(uv.x > 0. && uv.x < 1. && uv.y > 0.) v *= 1. - textureLod(uShade, min(uv, .97), log2(1. + t*.16)).a;
  }
${YURTS.map(
  (y) => /* glsl */ `  { float t = (${f(y.z)} - p.z)/uSun.z; if(t > 0.){ vec3 h = p + uSun*t; vec2 q = vec2((h.x - ${f(y.x)})/${f(YURT_BOX.half * 0.86)}, max(h.y - .5, 0.)/2.6); float s = .05 + t*.004; v *= smoothstep(1. - s, 1. + s, length(q*vec2(1., 1.) + vec2(0., q.x*q.x*.35))); } }`,
).join('\n')}
  /* неровности далёкого гребня: свет ложится широкими полосами */
  float band = vn(vec2(p.x*.031 - p.z*.007 + 3., p.z*.011));
  return v*mix(.35, 1., smoothstep(.22, .55, band));
}
`
