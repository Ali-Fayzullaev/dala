import { Mesh, PlaneGeometry } from 'three'
import type { MaterialKit } from './kit'
import { groundAt } from './terrain'

/** Ближняя долина. Дальше травы земля сама показывает волны ветра и пятна света. */
export function createLand(kit: MaterialKit) {
  const g = new PlaneGeometry(1500, 860, 300, 240)
  g.rotateX(-Math.PI / 2)
  g.translate(0, 0, -330)
  const pos = g.getAttribute('position')
  for (let i = 0; i < pos.count; i++) pos.setY(i, groundAt(pos.getX(i), pos.getZ(i), kit.variant.terrain))
  g.deleteAttribute('uv')
  g.deleteAttribute('normal')
  const m = kit.make({
    vertexShader: /* glsl */ `varying vec3 vW;
      void main(){ vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`,
    fragmentShader: /* glsl */ `varying vec3 vW;
      void main(){
        vec3 r = vW - cameraPosition; float d = length(r); r /= d;
        vec3 n = groundN(vW.xz);
        float mask = sunMask(vW.xz);
        float g = gust(vW.xz);
        vec3 alb = groundAlbedo(vW.xz);
        /* мелкий рисунок стеблей гаснет с расстоянием */
        float s = vn(vec2(vW.x*1.1, vW.z*.45))*.5 + vn(vW.xz*vec2(.42,.16))*.5;
        float back = pow(max(dot(normalize(r*vec3(1.,.3,1.)), uSun),0.), 4.);
      #if V == 2
        alb *= mix(.80, 1.06, step(.5, s)) * mix(.86, 1.12, smoothstep(.48,.52,g));
      #else
        alb *= mix(.62, 1.06, s) * mix(.86, 1.16, g);
      #endif
        alb *= mix(.42, .92, smoothstep(6., 70., d));
        n = normalize(n + vec3(uSun.x,0.,uSun.z)*.32*smoothstep(10.,60.,d));
        vec3 col = shade(alb, n, mask);
        col += alb*uLight*back*mask*smoothstep(8.,70.,d)*(.7+.9*g);
        gl_FragColor = vec4(air(col, vW, 1.), 1.);
      }`,
  })
  const mesh = new Mesh(g, m)
  mesh.frustumCulled = false
  return { root: mesh, dispose: () => g.dispose() }
}
