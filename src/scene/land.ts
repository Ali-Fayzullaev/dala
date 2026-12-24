import { BufferAttribute, BufferGeometry, Mesh } from 'three'
import type { MaterialKit } from './kit'

/** Сетка земли: у тропы частая, к краям долины редеет. Высоту даёт текстура рельефа. */
function grid() {
  const xs: number[] = []
  const zs: number[] = []
  for (let x = 0, d = 1.1; x < 760; x += d) {
    if (x > 60) d *= 1.055
    if (x) xs.unshift(-x)
    xs.push(x)
  }
  for (let z = 98; z > -770; z -= z > 24 ? 6 : z > -590 ? 1.25 : 6) zs.push(z)
  const pos = new Float32Array(xs.length * zs.length * 3)
  const ix = new Uint32Array((xs.length - 1) * (zs.length - 1) * 6)
  zs.forEach((z, j) => xs.forEach((x, i) => pos.set([x, 0, z], (j * xs.length + i) * 3)))
  let q = 0
  for (let j = 0; j < zs.length - 1; j++)
    for (let i = 0; i < xs.length - 1; i++) {
      const a = j * xs.length + i
      const b = a + xs.length
      ix.set([a, b, a + 1, a + 1, b, b + 1], q)
      q += 6
    }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(pos, 3))
  g.setIndex(new BufferAttribute(ix, 1))
  return g
}

/** Долина. Дальше травы земля сама показывает волны ветра и пятна света. */
export function createLand(kit: MaterialKit) {
  const g = grid()
  const m = kit.make({
    vertexShader: /* glsl */ `varying vec3 vW;
      void main(){ vW = vec3(position.x, ground(position.xz), position.z); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`,
    fragmentShader: /* glsl */ `varying vec3 vW;
      void main(){
        vec3 r = vW - cameraPosition; float d = length(r); r /= d;
        vec4 g4 = land(vW.xz);
        vec3 n = slopeN(g4);
        float mask = sunMask(vW.xz), g = gust(vW.xz), grass = smoothstep(.1, .7, g4.w);
        vec3 alb = groundAlbedo(vW.xz, g4);
        /* мелкий рисунок стеблей гаснет с расстоянием */
        float s = vn(vec2(vW.x*1.1, vW.z*.45))*.5 + vn(vW.xz*vec2(.42,.16))*.5;
        float back = pow(max(dot(normalize(r*vec3(1.,.3,1.)), uSun),0.), 4.)*uDisc;
        alb *= mix(1., mix(.62, 1.06, s) * mix(.86, 1.16, g), grass);
        alb *= mix(1., mix(.42, .92, smoothstep(6., 70., d)), grass);
        /* ложбины темнее бугров: рельеф читается и без солнца */
        alb *= clamp(1. - (g4.y*uSun.x + g4.z*uSun.z)*.9, .62, 1.3);
        n = normalize(n + vec3(uSun.x,0.,uSun.z)*.26*smoothstep(10.,60.,d)*grass);
        vec3 col = shade(alb, n, mask, vW);
        col += alb*uLight*back*mask*smoothstep(8.,70.,d)*(.7+.9*g)*grass;
        gl_FragColor = vec4(air(col, vW, 1.), 1.);
      }`,
  })
  const mesh = new Mesh(g, m)
  mesh.frustumCulled = false
  return { root: mesh, dispose: () => g.dispose() }
}
