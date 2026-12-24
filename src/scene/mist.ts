import { Group, Mesh, PlaneGeometry } from 'three'
import type { MaterialKit } from './kit'

/** Полосы тумана между планами. Идут медленно и каждая со своей скоростью. */
const BANKS = [
  { z: -2900, y: 26, h: 240, a: 0.6 },
  { z: -1750, y: 10, h: 130, a: 0.7 },
  { z: -1050, y: 0, h: 70, a: 0.75 },
  { z: -640, y: -2, h: 44, a: 0.7 },
  { z: -480, y: -3, h: 40, a: 0.55 },
  { z: -380, y: -4, h: 24, a: 0.6 },
  { z: -210, y: 1, h: 12, a: 0.5 },
  { z: -120, y: 1, h: 7, a: 0.4 },
]

export function createMist(kit: MaterialKit) {
  const root = new Group()
  const g = new PlaneGeometry(1, 1)
  BANKS.forEach((b, i) => {
    const w = Math.abs(b.z) * 3 + 300
    const m = kit.make({
      vertexShader: /* glsl */ `varying vec3 vW; varying vec2 vU;
        void main(){ vU = uv; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `varying vec3 vW; varying vec2 vU; uniform vec3 uB;
        void main(){
          float x = vW.x/max(uB.x, 44.);
          float t = uTime*.010*(1.+uB.z*.13);
          float n = fbm(vec2(x*.9 + t, vU.y*1.5 + uB.z*4. - t*.3));
          float top = .34 + n*.62;
          float a = (1. - smoothstep(top-.34, top+.06, vU.y)) * smoothstep(0., .22, vU.y);
          a *= .45 + .75*n;
          vec3 r = vW - cameraPosition; float d = length(r); r /= d;
          /* рядом с камерой полоса исчезает, краёв плоскости не видно */
          a *= smoothstep(26., 95., d);
          if(d < 420.) a *= uMist*uMist;
          vec3 c = mix(airColor(r), uMid*.9, d < 420. ? .45 : 0.)*1.03 + uLight*.05*pow(max(dot(r,uSun),0.), 5.);
          gl_FragColor = vec4(c, clamp(a*uB.y*uMist, 0., 1.));
        }`,
      transparent: true,
      depthWrite: false,
      uniforms: { uB: { value: [b.h, b.a, i + 1] } },
    })
    const mesh = new Mesh(g, m)
    mesh.scale.set(w, b.h, 1)
    mesh.position.set(0, b.y + b.h * 0.12, b.z)
    // порядок совпадает с порядком гор: дальние раньше
    mesh.renderOrder = 100 + ((b.z + 4300) / 4300) * 60
    root.add(mesh)
  })
  return { root, dispose: () => g.dispose() }
}
