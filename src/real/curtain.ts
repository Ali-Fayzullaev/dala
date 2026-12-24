import { Effect } from 'postprocessing'
import { Uniform, Vector3, type Texture } from 'three'

/**
 * Переход через траву: камера ныряет в ковыль, стебли у самого объектива закрывают кадр,
 * под ними меняется сцена. k: 0 травы нет, .5 закрыто полностью, 1 снова открыто.
 */
export class CurtainEffect extends Effect {
  constructor() {
    super(
      'Curtain',
      /* glsl */ `
      uniform float k, sway; uniform vec3 sunny, shady; uniform sampler2D grass;
      /* стена ковыля: v растёт вверх от корней, выше .8 пусто; ниже кадра картинка отражается и темнеет */
      vec4 wall(vec2 p, float size, float up, float shift, float blur){
        float v = (p.y - up)/size, d = abs(v);
        vec2 q = vec2(p.x/size + shift, 1. - min(d, 1.));
        q.x += sin(sway*1.1 + p.x*3. + shift*9.)*.006*max(v, 0.);
        vec4 a = v > .99 ? vec4(0.) : textureLod(grass, q, blur);
        a.rgb = pow(a.rgb, vec3(2.2))*mix(.30, 1., smoothstep(-.7, .75, v));
        return a;
      }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor){
        if(k <= 0. || k >= 1.){ outputColor = inputColor; return; }
        float rise = smoothstep(0., .46, k)*(1. - smoothstep(.54, 1., k));
        vec2 p = vec2((uv.x - .5)*aspect, uv.y);
        vec3 c = inputColor.rgb, light = shady*.25 + sunny*.80;
        /* камера ныряет: ближние кусты растут быстрее и сильнее размыты */
        for(int i=0;i<3;i++){
          float f = float(i), size = (1.25 + .75*f)*(.9 + .35*k);
          float top = mix(-.03 - .16*f, 2.05 + .1*f, pow(rise, 1.25 - .2*f));
          vec4 a = wall(p, size, top - size*.80, .31*f + (k - .5)*(.10 + .12*f), f*f*.45);
          c = mix(c, a.rgb*light*(1.05 - .16*f), a.a);
        }
        outputColor = vec4(c, inputColor.a);
      }`,
      {
        uniforms: new Map<string, Uniform>([
          ['k', new Uniform(0)],
          ['sway', new Uniform(0)],
          ['sunny', new Uniform(new Vector3(4.3, 3.3, 2.15))],
          ['shady', new Uniform(new Vector3(0.6, 0.6, 0.7))],
          ['grass', new Uniform(null)],
        ]),
      },
    )
  }
  set grass(t: Texture) {
    this.uniforms.get('grass')!.value = t
  }
  set(k: number, time: number) {
    this.uniforms.get('k')!.value = k
    this.uniforms.get('sway')!.value = time
  }
}
