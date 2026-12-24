import { Effect } from 'postprocessing'
import { Uniform, Vector3, type Texture, type PerspectiveCamera } from 'three'
import { curve } from '@/scene/progress'

/** Последний кадр захода: дальше беркут летит крупной картинкой. */
export const WING = { from: 0.2725, to: 0.2855, gain: 2, amb: [2.6, 2.5, 2.7], sun: [12, 9.4, 6.6] }
/** Середина птицы в метрах от камеры: вправо, вверх, вперёд. Крупное место крыла закрывает весь кадр на середине. */
const K = [0, 0.28, 0.5, 0.66, 0.85, 1]
const X = [-2.5, -0.95, 0.12, 0.62, 1.5, 3]
const Y = [0.42, 0.34, 0.25, 0.22, 0.2, 0.2]
const NEAR = Math.log(0.29)
const D = [Math.log(4.4), Math.log(1.25), NEAR, Math.log(0.36), Math.log(0.6), Math.log(1)]
export const wingAt = (k: number): [number, number, number] => [curve(K, X, k), curve(K, Y, k), Math.exp(curve(K, D, k))]

/** Крыло беркута проходит перед объективом. Рисуется поверх обеих сцен, под ним меняется время дня. */
export class WingEffect extends Effect {
  constructor() {
    super(
      'Wing',
      /* glsl */ `
      uniform float on, tall; uniform vec3 at, was, light, air; uniform sampler2D wa, ws;
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor){
        if(on < .5){ outputColor = inputColor; return; }
        vec2 s = (uv - .5)*2.*tall*vec2(aspect, 1.);
        vec4 A = vec4(0.); vec3 S = vec3(0.);
        /* смаз по ходу полёта: между прошлым и нынешним местом */
        for(int i=0;i<9;i++){
          vec3 c = mix(was, at, (float(i) + .5)/9.);
          vec2 p = (s*c.z - c.xy)/vec2(1.1, 2.695) + .5;
          if(p.x < 0. || p.x > 1. || p.y < 0. || p.y > 1.) continue;
          vec2 q = vec2(p.x, 1. - p.y); float lod = log2(max(2450.*c.z*2.*tall/2.695/resolution.y, 1.));
          vec4 a = textureLod(wa, q, lod);
          A += vec4(pow(a.rgb, vec3(2.2))*a.a, a.a)/9.; S += pow(textureLod(ws, q, lod).rgb, vec3(2.2))*a.a/9.;
        }
        outputColor = vec4(inputColor.rgb*(1. - A.a) + (A.rgb*air + S*light)/${WING.gain.toFixed(1)}, inputColor.a);
      }`,
      {
        uniforms: new Map<string, Uniform>([
          ['on', new Uniform(0)],
          ['tall', new Uniform(0.4)],
          ['at', new Uniform(new Vector3())],
          ['was', new Uniform(new Vector3())],
          ['light', new Uniform(new Vector3(...WING.sun))],
          ['air', new Uniform(new Vector3(...WING.amb))],
          ['wa', new Uniform(null)],
          ['ws', new Uniform(null)],
        ]),
      },
    )
  }
  set pictures(p: { 'wing-a': Texture; 'wing-s0': Texture }) {
    this.uniforms.get('wa')!.value = p['wing-a']
    this.uniforms.get('ws')!.value = p['wing-s0']
  }
  /** Возвращает, виден ли сейчас проход. */
  set(p: number, cam: PerspectiveCamera) {
    const k = (p - WING.from) / (WING.to - WING.from)
    const on = k > 0 && k < 1 && !!this.uniforms.get('wa')!.value
    this.uniforms.get('on')!.value = on ? 1 : 0
    if (!on) return false
    this.uniforms.get('tall')!.value = Math.tan((cam.fov * Math.PI) / 360)
    this.uniforms.get('at')!.value.set(...wingAt(k))
    this.uniforms.get('was')!.value.set(...wingAt(k - 0.011))
    return true
  }
}
