import { BufferGeometry, Float32BufferAttribute, Mesh } from 'three'
import type { MaterialKit } from './kit'

/** Ось Млечного Пути: полоса поднимается из-за озера наискось. */
export const GALAXY = [0.8, 0.44, -0.41] as const

const STARS = /* glsl */ `
float starLayer(vec3 d, float n, float keep, float px, out float tint){
  vec3 p = d*n, i = floor(p), r = h33(i + n);
  tint = r.y;
  if(r.x > keep) return 0.;
  /* звезда держится в середине клетки и не обрезается её краем */
  vec3 s = normalize(i + .3 + .4*h33(i.zxy + 7.));
  float l = length(d - s);
  /* почти все звёзды мелкие, ярких единицы */
  float size = px*(.62 + .95*pow(r.z, 9.));
  float b = .16 + .5*r.z*r.z + 2.4*pow(r.z, 14.);
  float tw = .72 + .28*sin(uTime*(1.2 + 3.*r.y) + r.x*900.);
  return exp(-l*l/(size*size))*b*tw;
}
vec3 nightSky(vec3 d, float px){
  vec3 ax = normalize(vec3(${GALAXY.join(',')}));
  float lat = dot(d, ax);
  vec3 u = normalize(cross(ax, vec3(0.,1.,.2))), v = cross(ax, u);
  float lon = atan(dot(d, u), dot(d, v));
  vec2 q = vec2(lon*2.4, lat*5.);
  float warp = fbm(q*1.3 + 3.);
  float cloud = fbm(q*vec2(1.5, 1.9) + warp*1.6);
  float core = exp(-lat*lat*22.);
  float wide = exp(-lat*lat*5.5);
  /* тёмные рукава пыли вдоль середины */
  float dust = smoothstep(.40, .66, fbm(q*vec2(2.1, 3.4) + warp*2.2 + 11.)) * exp(-lat*lat*46.);
  float glow = wide*.24 + core*(.25 + smoothstep(.22, .74, cloud)*1.75);
  glow *= 1. - dust*.88;
  float heart = exp(-pow(lon - 1.1, 2.)*.7);
  vec3 col = mix(vec3(.115,.170,.330), vec3(.52,.36,.33), core*heart*.75) * glow * (.42 + .75*heart);
  float t;
  float s = starLayer(d, 24., .34, px*1.5, t)*1.5; col += s*mix(vec3(.72,.84,1.25), vec3(1.25,.98,.72), step(.72, t));
  s = starLayer(d, 62., .13 + .22*wide, px, t); col += s*mix(vec3(.75,.86,1.2), vec3(1.15,.95,.78), step(.8, t));
  s = starLayer(d, 138., .06 + .34*min(glow, 1.4), px*.86, t); col += s*.60*vec3(.86,.92,1.1);
  return col * smoothstep(-.02, .22, d.y);
}
`

const FRAG = /* glsl */ `${STARS}
float puff(vec2 p){ float s = 0., a = .56; for(int i=0;i<3;i++){ s += a*abs(vn(p)*2.-1.); p = ROT*p*2.15 + 4.3; a *= .46; } return s*1.5; }
varying vec3 vDir;
void main(){
  vec3 d = normalize(vDir);
  float y = max(d.y, 0.);
  float ang = acos(clamp(dot(d, uSun), -1., 1.));
  vec3 col = mix(airColor(d), uMid, smoothstep(.10, .30, y));
  col = mix(col, uTop, smoothstep(.16, .62, y));
  if(uNight > .001) col += nightSky(d, max(length(fwidth(d))*.62*uPx, .0009))*uNight;
  float day_ = 1. - uNight;
  if(day_ > .001){
    vec2 cp = d.xz / (y + .16);
    /* перистые: тонкие длинные пряди */
    vec2 q = mat2(.94,.34,-.34,.94) * cp;
    float f = fbm(q*vec2(.32, 1.9) + vec2(uTime*.003, fbm2(q*.6)*1.6));
    float f3 = fbm2(q*vec2(1.1, 7.) + 4.);
    float veil_ = smoothstep(.46, .82, f)*(.55+.45*f3)*smoothstep(.06, .24, y);
    col = mix(col, uLow*1.04 + uLight*.22*exp(-ang*1.8), veil_*mix(.62, .30, uCloud)*day_);
    /* кучевые: два ряда, круглые верха, ровный тёмный низ */
    if(uCloud > .001){
      float az = atan(d.x, -d.z), saz = atan(uSun.x, -uSun.z);
      for(int i=0;i<3;i++){
        float fi = float(i), S = 7.5 - fi*1.9, b = .105 + fi*.105;
        float u = az*S + uTime*.0035*(1.+fi*.6) + fi*31.7;
        float m = vn(vec2(u*.42, fi*9.3+2.));
        float base = b + (vn(vec2(u*.42, fi*5.1+40.))-.5)*.05;
        float v = d.y - base;
        float H = smoothstep(.40, .82, m)*(.115 + fi*.035);
        if(H < .004 || v < -.03 || v > .26) continue;
        vec2 p = vec2(u, v*S);
        vec2 to = normalize(vec2(saz - az, uSun.y - d.y))*.05*S*.42;
        float fr = 1.5 + fi*.35; /* верхние ряды крупнее на экране: клубы в них мельче */
        float dens = H*(.58 + .74*puff(p*fr + fi*7.)) - v;
        float dens2 = H*(.58 + .74*puff((p + to)*fr + fi*7.)) - v - to.y/S;
        float a = smoothstep(0., .016, dens)*smoothstep(-.014, .012, v + (vn(p*vec2(2.6,1.))-.5)*.022);
        float lift = clamp(v/(H*1.1), 0., 1.);
        float k = clamp(.34 + (dens - dens2)*13. + lift*.42 - .16, 0., 1.);
        k = smoothstep(.16, .50, k)*.5 + smoothstep(.50, .84, k)*.5;
        vec3 dark = mix(uMid, uTop, .50)*.86 + uLow*.07;
        vec3 bright = mix(uLow, vec3(1.), .42*smoothstep(.1,.4,uSun.y))*.94 + uLight*.19;
        vec3 cc = mix(dark, bright, k);
        cc += uLight*(1.-smoothstep(.0,.05,dens))*exp(-ang*3.)*.6;
        cc = mix(cc, airColor(d), .46 - fi*.13);
        col = mix(col, cc, a*uCloud*day_*.95);
      }
    }
  }
  float halo = uDisc*uGlow;
  col += uLight*halo*(exp(-ang*11.)*.62 + exp(-ang*3.1)*.20);
  float disc = (1. - smoothstep(.0150, .0185, ang))*uDisc;
  col = mix(col, uLight*5.5, disc);
  gl_FragColor = vec4(col, 1.);
}`

export function createSky(kit: MaterialKit) {
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute([-1, -1, 1, 3, -1, 1, -1, 3, 1], 3))
  const m = kit.make({
    vertexShader: /* glsl */ `varying vec3 vDir;
      void main(){
        /* работает и с зеркальной проекцией: знак m00 меняет сторону */
        vec3 v = vec3(position.x / projectionMatrix[0][0], position.y / projectionMatrix[1][1], -1.);
        vDir = transpose(mat3(viewMatrix)) * v;
        gl_Position = vec4(position.xy, 1., 1.);
      }`,
    fragmentShader: FRAG,
    depthWrite: false,
  })
  const mesh = new Mesh(g, m)
  mesh.frustumCulled = false
  mesh.renderOrder = 50
  return mesh
}
