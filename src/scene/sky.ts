import { BufferGeometry, Float32BufferAttribute, Mesh, ShaderMaterial } from 'three'
import type { MaterialKit } from './kit'

const FRAG = /* glsl */ `
varying vec3 vDir;
void main(){
  vec3 d = normalize(vDir);
  float y = max(d.y, 0.);
  float ang = acos(clamp(dot(d, uSun), -1., 1.));
  vec3 col;
#if V == 2
  /* плакат: дуги света от солнца ровными тонами */
  float g = (y*1.55 + ang*.52);
  float n = g*9.5 + (vn(d.xy*vec2(9.,26.))-.5)*.22;
  float w = max(fwidth(n), .012);
  float b = (floor(n) + smoothstep(1.-w*1.6, 1., fract(n))) / 9.5;
  col = mix(uLow*1.08 + uLight*.10*uGlow*exp(-ang*3.), uMid, smoothstep(.20, .62, b));
  col = mix(col, uTop, smoothstep(.50, 1.05, b));
  /* плоские облака-лезвия */
  float az = atan(d.x, -d.z);
  for(int i=0;i<3;i++){
    float fi = float(i);
    float cy = .235 + fi*.085;
    float ph = az*(2.2+fi*.7) + fi*4.7 + uTime*.0035*(1.+fi*.4);
    float th = (vn(vec2(ph, fi*9.))-.47)*.075;
    float edge = (vn(vec2(ph*7., fi))-.5)*.007;
    float body = smoothstep(0., .0016, th + edge*step(d.y, cy) - abs(d.y-cy)*(d.y>cy?1.9:4.2));
    vec3 cc = mix(uMid, uLow, .62) + uLight*.10*uGlow;
    float under = smoothstep(0., .0016, cy - d.y);
    cc = mix(cc, mix(uLow, uLight, .35), under*exp(-ang*2.2)*.9);
    col = mix(col, cc, body*.86);
  }
  float disc = 1. - smoothstep(.0535, .0550, ang);
  col = mix(col, vec3(1.45,1.08,.60), disc);
  col += uLight*.05*uGlow*exp(-ang*5.);
#else
  col = mix(airColor(d), uMid, smoothstep(.12, .34, y));
  col = mix(col, uTop, smoothstep(.22, .72, y));
  vec2 cp = d.xz / (y + .16);
  #if V == 1
  /* гуашь: рыхлые облака, свет подчёркивает нижний край */
  vec2 q = cp*vec2(.62, 1.05) + vec2(uTime*.004, 0.);
  float f = fbm(q + fbm2(q*1.7)*.9);
  float f2 = fbm(q + fbm2(q*1.7)*.9 - normalize(uSun.xz)*.16);
  float cov = smoothstep(.50, .70, f) * smoothstep(.07, .2, y);
  float edge = clamp((f - f2)*4.2 + .42, 0., 1.);
  vec3 cc = mix(mix(uMid, uTop, .35), uLow*1.02 + uLight*.16*exp(-ang*1.4), edge);
  col = mix(col, cc, cov*.82);
  col += uLight*uGlow*(exp(-ang*9.)*.34 + exp(-ang*2.6)*.13);
  float disc = 1. - smoothstep(.0225, .027, ang);
  col = mix(col, uLight*1.7, disc);
  #else
  /* ковыль: чистый воздух и тонкие перистые облака */
  vec2 q = mat2(.94,.34,-.34,.94) * cp;
  float f = fbm(q*vec2(.32, 1.9) + vec2(uTime*.003, fbm2(q*.6)*1.6));
  float f3 = fbm2(q*vec2(1.1, 7.) + 4.);
  float cov = smoothstep(.46, .82, f)*(.55+.45*f3)*smoothstep(.06, .24, y);
  col = mix(col, uLow*1.04 + uLight*.22*exp(-ang*1.8), cov*mix(.42, .66, clamp(uMist*1.3-.3, 0., 1.)));
  col += uLight*uGlow*(exp(-ang*11.)*.62 + exp(-ang*3.1)*.20);
  float disc = 1. - smoothstep(.0150, .0185, ang);
  col = mix(col, uLight*5.5, disc);
  #endif
#endif
  gl_FragColor = vec4(col, 1.);
}`

export function createSky(kit: MaterialKit) {
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute([-1, -1, 1, 3, -1, 1, -1, 3, 1], 3))
  const m: ShaderMaterial = kit.make({
    vertexShader: /* glsl */ `varying vec3 vDir;
      void main(){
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
