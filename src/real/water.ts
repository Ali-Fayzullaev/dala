import { HalfFloatType, Mesh, PerspectiveCamera, PlaneGeometry, Scene, Vector3, WebGLRenderTarget, type IUniform, type WebGLRenderer } from 'three'
import type { Real } from './kit'
import { DARK, VISTA } from './vista'

/**
 * Озеро на высоте 0. Небо и горы отражаются точно, как функция взгляда; предметы приходят снимком зеркальной камеры.
 * night: отражение переходит в ночное небо, calm: 1 рябь, 0 чистое зеркало.
 */
export function createWater(kit: Real, uniforms: Record<string, IUniform>, deep: IUniform<Vector3>) {
  const target = new WebGLRenderTarget(4, 4, { type: HalfFloatType })
  const night = { value: 0 }
  const calm = { value: 1 }
  const glint = { value: 1 }
  const quiet = { value: 0 }
  const m = kit.make(
    /* glsl */ `varying vec3 vW; varying vec4 vP; void main(){ vec4 w = modelMatrix*vec4(position, 1.); vW = w.xyz; vP = projectionMatrix*viewMatrix*w; gl_Position = vP; }`,
    /* glsl */ `varying vec3 vW; varying vec4 vP; uniform sampler2D uMirror; uniform float uNight, uCalm, uGlint, uQuiet; ${VISTA}${DARK}
    float wave(vec2 q, float d){
      float t = uTime;
      return vn(q*vec2(.32, .8) + vec2(t*.32, t*.24)) + vn(mat2(.8,.6,-.6,.8)*q*vec2(1.1, 2.1) + vec2(-t*.5, t*.6))*.40*(1. - smoothstep(50., 160., d)) + vn(q*vec2(3.4, 5.6) + vec2(t*.9, -t*.8))*.13*(1. - smoothstep(14., 46., d));
    }
    void main(){
      vec3 v = vW - cameraPosition; float d = length(v); v /= d; vec2 q = vW.xz;
      float e = .05 + d*.006, h = wave(q, d); vec2 g = vec2(wave(q + vec2(e, 0.), d) - h, wave(q + vec2(0., e), d) - h)/e;
      /* полосы ряби от ветра рядом с гладкими окнами */
      float wind = smoothstep(.36, .72, vn(q*vec2(.006, .035) + vec2(uTime*.015, 0.) + 3.)*.7 + vn(q*vec2(.03, .13) + 9.)*.3);
      float amp = mix(.012, .075, wind)*uCalm/(1. + d*.008);
      vec3 n = normalize(vec3(-g.x*amp, 1., -g.y*amp)), r = reflect(v, n); r.y = abs(r.y); r = normalize(r);
      float rough = amp*2., lod = clamp(log2(1. + rough*26.), 0., 2.5)*uCalm;
      vec3 sky = uNight < .999 ? vista(r, 1. - min(uCalm*4., 1.), lod) : vec3(0.);
      /* дорожка солнца: блеск отдельных волн */
      float s = max(dot(r, uSun), 0.), tight = mix(9000., 700., clamp(amp*18., 0., 1.)); sky += uLight*pow(s, tight)*tight*.012*uGlint*uCalm*(1. - uNight);
      vec2 sh = normalize(uSun.xz); float side = dot(normalize(v.xz), vec2(-sh.y, sh.x)), low = -v.y;
      float sparkle = smoothstep(.62, .95, vn(q*vec2(1.7, 3.6)*(1. + 6./(d + 2.)) + vec2(uTime*.7, -uTime*1.1))*.6 + vn(q*vec2(5.3, 9.) - uTime*1.6)*.55);
      sky += uLight*(step(0., dot(v.xz, sh)))*exp(-side*side*mix(1500., 160., clamp(low*3., 0., 1.)))*exp(-pow((low - uSun.y)/.13, 2.))*(sparkle*7. + .35)*uGlint*uCalm*(1. - uNight);
      /* под ценами на узком экране вода не ярче неба: блик не спорит с буквами */
      float quiet = uQuiet*(1. - smoothstep(.53, .60, vP.y/vP.w*.5 + .5)), top = max(max(sky.r, sky.g), sky.b); sky *= mix(1., min(1., 1.3/max(top, .001)), quiet);
      if(uNight > .001) sky = mix(sky, dark(r, lod*.6), uNight);
      vec2 uv = vP.xy/vP.w*.5 + .5; uv += vec2(n.x, n.z*2.2)*clamp(6./(d + 4.), .12, .8)*.9;
      vec4 o = texture2D(uMirror, clamp(uv, .001, .999)); sky = sky*(1. - o.a) + o.rgb;
      float cosv = max(dot(-v, n), 0.), f = .02 + .98*pow(1. - cosv, 5.); f = mix(1., f, uCalm);
      vec3 body = (uAmb*vec3(.018,.046,.052) + uLight*vec3(.010,.016,.012))*(1. - uNight) + uDeep*.05;
      vec3 c = body*(1. - f) + sky*mix(1., .92, uCalm)*max(f, mix(1., .30, uCalm));
      gl_FragColor = vec4(mix(c, uNight > .5 ? c : air(c, vW, .5), uCalm), 1.);
    }`,
    { ...uniforms, uMirror: { value: target.texture }, uNight: night, uCalm: calm, uGlint: glint, uQuiet: quiet, uDeep: deep, uMilky: { value: kit.pics.milky! } },
    false,
  )
  const mesh = new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), m)
  mesh.scale.set(5000, 1, 2600)
  mesh.position.set(0, 0, -900)
  mesh.frustumCulled = false
  mesh.renderOrder = -5
  const eye = new PerspectiveCamera()
  // слой 1: предметы, которые видны в воде
  eye.layers.set(1)
  return {
    mesh,
    night,
    calm,
    /** Сила солнечной дорожки: 0, пока солнце за хребтом. */
    glint,
    /** 1: нижняя половина озера без ярких бликов, на ней стоят цены. */
    quiet,
    /** Снимок предметов камерой под водой: тот же кадр, отражённый от поверхности. */
    reflect(gl: WebGLRenderer, scene: Scene, cam: PerspectiveCamera) {
      eye.projectionMatrix.copy(cam.projectionMatrix)
      eye.projectionMatrixInverse.copy(cam.projectionMatrixInverse)
      eye.matrixAutoUpdate = false
      eye.matrixWorldAutoUpdate = false
      // мир под водой: y меняет знак до камеры
      eye.matrixWorldInverse.copy(cam.matrixWorldInverse)
      const k = eye.matrixWorldInverse.elements
      k[4] = -k[4]!
      k[5] = -k[5]!
      k[6] = -k[6]!
      eye.matrixWorld.copy(eye.matrixWorldInverse).invert()
      gl.setRenderTarget(target)
      gl.setClearColor(0, 0)
      gl.clear()
      gl.render(scene, eye)
      gl.setRenderTarget(null)
    },
    resize: (w: number, h: number) => target.setSize(Math.max(4, w >> 1), Math.max(4, h >> 1)),
    dispose: () => target.dispose(),
  }
}
