/** Чем сцены отличаются: рельеф `float ground(vec2)` и тени `float sunAt(vec3)`. */
export type Place = { ground: string; shade: string; /** Два неба сразу: одно переходит в другое. */ dusk?: boolean }

/** Общий GLSL кадра: небо из HDRI, облака, воздух, ветер. */
export const real = ({ ground, shade, dusk }: Place) => /* glsl */ `
uniform float uTime, uLift, uMist, uFront, uFireLit, uSpin, uStill; uniform vec3 uSun, uAmb, uLight, uFireAt; uniform sampler2D uSky, uShade;
${ground}
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for(int i=0;i<4;i++){ s += a*vn(p); p = mat2(.8,.6,-.6,.8)*p*2.03 + 7.1; a *= .5; } return s/.9375; }
vec3 toLin(vec3 c){ return mix(c/12.92, pow((c+.055)/1.055, vec3(2.4)), step(.04045, c)); }

/* костёр: свет гаснет с квадратом расстояния. На землю он падает косо и гаснет ещё быстрее */
vec3 fireAt(vec3 p){ vec3 d = p - uFireAt; return vec3(1.,.52,.21)*uFireLit/(.7 + dot(d, d)); }
vec3 fireOn(vec3 p){ vec3 d = p - uFireAt; float r = dot(d, d); return vec3(1.,.60,.30)*uFireLit*(.9/sqrt(r + .81)/(.7 + r) + .024/(1. + r*.02)); }

/* небо записано логарифмом: 8 бит хватает от тени до ореола солнца */
${
  dusk
    ? `uniform sampler2D uSky2; uniform float uBlend, uLift2; uniform vec2 uPan;
/* за краем снимка небо продолжается зеркально */
vec3 page(sampler2D t, float az, float el, float lod){ vec2 uv = vec2(az/2.16421 + .5, (.872665 - el)/.925025); uv.x = 1. - abs(1. - mod(uv.x, 2.)); return (exp2(textureLod(t, clamp(uv, .002, .998), lod).rgb*6.40939) - 1.)/6.; }
vec3 skyAt(float az, float el, float lod){ return mix(page(uSky, az - uPan.x, el - uLift, lod), page(uSky2, az - uPan.y, el - uLift2, lod), uBlend); }`
    : `vec3 skyAt(float az, float el, float lod){
  vec2 uv = vec2(az/2.16421 + .5, (.872665 - (el - uLift))/.925025);
  return (exp2(textureLod(uSky, clamp(uv, .002, .998), lod).rgb*6.40939) - 1.)/6.;
}`
}
/* облака плывут: два сдвинутых кадра неба сменяют друг друга, ореол солнца остаётся на месте */
vec3 skyFlow(float az, float el, float lod){
  float t = uTime/46.; vec2 v = vec2(.075, .010)*smoothstep(.02, .6, el);
  float a = fract(t), b = fract(t + .5);
  return mix(skyAt(az - v.x*(a - .5), el - v.y*(a - .5), lod), skyAt(az - v.x*(b - .5), el - v.y*(b - .5), lod), abs(a*2. - 1.));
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
${shade}
`
