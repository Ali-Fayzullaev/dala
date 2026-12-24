import { Group, Mesh, PlaneGeometry } from 'three'
import type { MaterialKit } from './kit'

/** Полосы тумана между планами. Идут медленно и каждая со своей скоростью. */
const BANKS = {
  1: [
    { z: -2700, y: 60, h: 420, a: 0.6 },
    { z: -1650, y: 24, h: 210, a: 0.7 },
    { z: -1000, y: 8, h: 120, a: 0.75 },
    { z: -560, y: 2, h: 66, a: 0.6 },
    { z: -425, y: -4, h: 58, a: 0.85 },
    { z: -350, y: -8, h: 30, a: 0.5 },
    { z: -236, y: 1, h: 24, a: 0.42 },
    { z: -140, y: 0, h: 15, a: 0.32 },
  ],
  2: [
    { z: -3000, y: 60, h: 420, a: 0.42 },
    { z: -2100, y: 30, h: 230, a: 0.46 },
    { z: -1400, y: 12, h: 130, a: 0.55 },
    { z: -900, y: 4, h: 84, a: 0.6 },
    { z: -560, y: 8, h: 52, a: 0.65 },
    { z: -415, y: 6, h: 40, a: 0.8 },
    { z: -225, y: 3, h: 15, a: 0.5 },
  ],
  3: [
    { z: -2900, y: 26, h: 240, a: 0.6 },
    { z: -1700, y: 10, h: 130, a: 0.7 },
    { z: -950, y: 0, h: 70, a: 0.75 },
    { z: -600, y: -2, h: 44, a: 0.7 },
    { z: -480, y: -3, h: 40, a: 0.55 },
    { z: -380, y: -4, h: 24, a: 0.6 },
    { z: -210, y: 1, h: 12, a: 0.5 },
    { z: -120, y: 1, h: 7, a: 0.4 },
  ],
}

export function createMist(kit: MaterialKit) {
  const root = new Group()
  const g = new PlaneGeometry(1, 1)
  BANKS[kit.variant.id].forEach((b, i) => {
    const w = Math.abs(b.z) * 3 + 300
    const m = kit.make({
      vertexShader: /* glsl */ `varying vec3 vW; varying vec2 vU;
        void main(){ vU = uv; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `varying vec3 vW; varying vec2 vU; uniform vec3 uB;
        void main(){
          float x = vW.x/max(uB.x, 44.);
          float t = uTime*.010*(1.+uB.z*.13);
        #if V == 2
          float top = .50 + (vn(vec2(x*.8 + t, uB.z*3.))-.5)*.62 + (vn(vec2(x*2.3 + t*1.4, uB.z*5.))-.5)*.18;
          float a = 1. - smoothstep(top-.10, top+.015, vU.y);
          a *= smoothstep(0., .25, vU.y);
          a *= .62 + .38*smoothstep(top-.5, top, vU.y);
        #else
          float n = fbm(vec2(x*.9 + t, vU.y*1.5 + uB.z*4. - t*.3));
          float top = .34 + n*.62;
          float a = (1. - smoothstep(top-.34, top+.06, vU.y)) * smoothstep(0., .22, vU.y);
          a *= .45 + .75*n;
        #endif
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
