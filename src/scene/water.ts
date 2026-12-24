import { BufferGeometry, Float32BufferAttribute, HalfFloatType, Matrix4, Mesh, MirroredRepeatWrapping, PerspectiveCamera, Plane, Scene, Vector3, Vector4, WebGLRenderTarget, type WebGLRenderer } from 'three'
import type { MaterialKit } from './kit'
import { LAKE, WATER } from './layout'

const VERT = /* glsl */ `varying vec3 vW;
void main(){ vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`

const FRAG = /* glsl */ `varying vec3 vW;
uniform sampler2D uMirror; uniform mat4 uMirrorPV; uniform float uCalm;
/* рябь: три октавы бегущего шума, отдаём наклон поверхности */
float waveH(vec2 q, float d){
  float t = uTime;
  return vn(q*vec2(.55, 1.1) + vec2(t*.35, t*.22))*1.
       + vn(ROT*q*vec2(1.7, 2.6) + vec2(-t*.5, t*.62))*.42*(1. - smoothstep(35., 90., d))
       + vn(q*vec2(4.6, 6.4) + vec2(t*.9, -t*.8))*.15*(1. - smoothstep(12., 34., d));
}
void main(){
  vec3 r = vW - cameraPosition; float d = length(r); r /= d;
  vec4 g4 = land(vW.xz);
  float deep = max(vW.y - g4.x, 0.);
  vec2 q = vW.xz;
  float e = .05 + d*.004;
  float h = waveH(q, d);
  vec2 s = vec2(waveH(q + vec2(e, 0.), d) - h, waveH(q + vec2(0., e), d) - h)/e;
  /* полосы ряби от ветра рядом с гладкими окнами */
  float wind = smoothstep(.38, .70, vn(q*vec2(.010, .040) + vec2(uTime*.02, 0.) + 3.)*.7 + vn(q*vec2(.05, .16) + 9.)*.3);
  float amp = mix(.012, .060, wind)*uCalm*smoothstep(.0, .5, deep)/(1. + d*.010);
  vec3 n = normalize(vec3(-s.x*amp, 1., -s.y*amp*1.6));
  /* луч отражается от ряби и попадает в снимок зеркального мира */
  vec3 far = vW + reflect(r, n)*max(60., d*.5);
  vec4 m = uMirrorPV*vec4(far, 1.);
  vec3 mirror = textureLod(uMirror, m.xy/m.w*.5 + .5, 0.).rgb;
  float cosv = max(dot(-r, n), 0.);
  float fres = mix(.42 + .58*pow(1. - cosv, 3.), 1., 1. - uCalm);
  /* толща: у берега видно дно, дальше сине-зелёная глубина */
  float mask = cloudShade(q);
  vec3 bed = groundAlbedo(q, g4)*.7*(uAmb + uLight*.45*mask);
  vec3 body = mix(vec3(.030, .075, .085)*(uAmb*1.3 + uLight*.5), bed, exp(-deep*2.4));
  vec3 col = mix(body, mirror, fres*mix(.35, 1., smoothstep(0., .35, deep)));
  /* тонкая светлая кромка у песка */
  col += (uAmb*.3 + uLight*.22)*(1. - smoothstep(.0, .05, abs(deep - .045 - .03*vn(q*1.7 + uTime*.25))))*.35;
  gl_FragColor = vec4(mix(air(col, vW, .6), mirror, 1. - uCalm), 1.);
}`

/** Озеро. Отражение: второй снимок сцены камерой под водой, его можно снять в другое время суток. */
export function createWater(kit: MaterialKit) {
  const g = new BufferGeometry()
  const [x0, x1, z0, z1] = [LAKE.x - LAKE.rx - 30, LAKE.x + LAKE.rx + 30, LAKE.z - LAKE.rz - 26, LAKE.z + LAKE.rz + 26]
  g.setAttribute('position', new Float32BufferAttribute([x0, WATER, z1, x1, WATER, z1, x0, WATER, z0, x1, WATER, z0], 3))
  g.setIndex([0, 1, 2, 2, 1, 3])
  const target = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: 4, wrapS: MirroredRepeatWrapping, wrapT: MirroredRepeatWrapping })
  // у самой поверхности зеркало занимает весь кадр: там нужен снимок в полном размере
  const sharp = target.clone()
  const image = { value: target.texture }
  const pv = new Matrix4()
  const calm = { value: 1 }
  const mesh = new Mesh(g, kit.make({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uMirror: image, uMirrorPV: { value: pv }, uCalm: calm } }))
  mesh.frustumCulled = false
  mesh.renderOrder = -2

  const eye = new PerspectiveCamera()
  eye.matrixAutoUpdate = false
  const plane = new Plane()
  const up = new Vector3(0, 1, 0)
  const at = new Vector3(0, WATER + 0.005, 0)
  const clip = new Vector4()
  const q = new Vector4()

  /** Камера под водой: то же место и поворот, отражённые от поверхности. */
  const aim = (cam: PerspectiveCamera) => {
    eye.position.set(cam.position.x, 2 * WATER - cam.position.y, cam.position.z)
    eye.rotation.set(-cam.rotation.x, cam.rotation.y, -cam.rotation.z, 'YXZ')
    eye.updateMatrix()
    eye.matrixWorld.copy(eye.matrix)
    eye.matrixWorldInverse.copy(eye.matrix).invert()
    eye.fov = cam.fov
    eye.aspect = cam.aspect
    eye.near = cam.near
    eye.far = cam.far
    eye.updateProjectionMatrix()
    pv.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse)
    // ближняя плоскость ложится на воду (Lengyel): дно в отражение не попадает
    plane.setFromNormalAndCoplanarPoint(up, at).applyMatrix4(eye.matrixWorldInverse)
    const e = eye.projectionMatrix.elements
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant)
    q.set((Math.sign(clip.x) + e[8]!) / e[0]!, (Math.sign(clip.y) + e[9]!) / e[5]!, -1, (1 + e[10]!) / e[14]!)
    clip.multiplyScalar(2 / clip.dot(q))
    e[2] = clip.x
    e[6] = clip.y
    e[10] = clip.z + 1
    e[14] = clip.w
    eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert()
  }

  return {
    mesh,
    /** 1 обычная рябь, 0 чистое зеркало */
    calm,
    resize(w: number, h: number, full: boolean, scale = 0.5) {
      target.setSize(Math.max(4, Math.round(w * scale)), Math.max(4, Math.round(h * scale)))
      sharp.setSize(full ? w : 4, full ? h : 4)
    },
    reflect(gl: WebGLRenderer, scene: Scene, cam: PerspectiveCamera, close: boolean) {
      aim(cam)
      const out = close && sharp.width > 4 ? sharp : target
      image.value = out.texture
      kit.shared.uPx.value = out === sharp ? 1 : 0.62
      mesh.visible = false
      gl.setRenderTarget(out)
      gl.clear()
      gl.render(scene, eye)
      gl.setRenderTarget(null)
      mesh.visible = true
      kit.shared.uPx.value = 1
    },
    dispose() {
      g.dispose()
      target.dispose()
      sharp.dispose()
    },
  }
}
