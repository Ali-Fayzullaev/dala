import { Effect } from 'postprocessing'
import { ShaderChunk, Uniform, Vector4 } from 'three'

// AgX из three: светлое уходит в белый мягко, как на плёнке
const AGX = ShaderChunk.tonemapping_pars_fragment
  .replace(/#ifndef saturate[\s\S]*?#endif/, '')
  .replace(/uniform float toneMappingExposure;/, 'const float toneMappingExposure = 1.;')

/** Плёнка: выдержка, мягкие света, спокойный цвет, зерно и виньетка. */
export class FilmEffect extends Effect {
  constructor() {
    super(
      'Film',
      /* glsl */ `
      uniform float exposure, hush, panel, foot; uniform vec4 flood;
      ${AGX}
      float fg(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      float grain(vec2 p){ vec2 i = floor(p), f = fract(p); return mix(mix(fg(i), fg(i+vec2(1,0)), f.x), mix(fg(i+vec2(0,1)), fg(i+vec2(1,1)), f.x), f.y); }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor){
        vec2 q = uv - .5;
        vec3 c = max(inputColor.rgb, 0.)*exposure*(1. - dot(q*vec2(1., .9), q)*.75);
        /* пока видна первая фраза, ближняя трава под ней в тени облака */
        float under = (1. - smoothstep(.20, .42, uv.y))*(aspect < 1. ? 1. : 1. - smoothstep(.42, .72, uv.x));
        c *= 1. - .62*hush*under;
        /* за формой темнее: она стоит в тени от двери */
        float shade = aspect < 1. ? .12 + .80*(1. - smoothstep(.46, .60, uv.y)) : 1. - smoothstep(.16, .52, uv.x);
        c *= 1. - .80*panel*shade;
        /* цены стоят на воде, вода под ними темнее */
        c *= 1. - foot*(aspect < 1. ? .66*(1. - smoothstep(.50, .64, uv.y)) : .70*(1. - smoothstep(.20, .46, uv.y)));
        /* солнце бьёт в объектив: свет растекается от него по кадру */
        if(flood.z > 0. && aspect < 1.){
          /* узкий экран светится весь, белая вспышка бьёт в глаза: вместо неё золотая дымка */
          float k = pow(flood.z/3.6, .625), r = length((uv - flood.xy)*vec2(aspect, 1.));
          c = mix(c, vec3(.34,.155,.075) + vec3(1.9,1.12,.52)*exp(-r*3.4) + vec3(.35,.20,.09)*exp(-r*1.2), .94*smoothstep(0., 1., k));
        } else if(flood.z > 0.){ float r = length((uv - flood.xy)*vec2(aspect, 1.)); c = c*(1. + flood.z*.35) + vec3(1.,.70,.36)*flood.z*(exp(-r*flood.w) + .12*flood.z*.1); }
        c = AgXToneMapping(c);
        vec3 s = pow(max(c, 0.), vec3(1./2.2));
        /* печать: чуть плотнее тени, цвет вернуть после AgX */
        s = mix(s, s*s*(3. - 2.*s), .42);
        float l = dot(s, vec3(.3,.59,.11));
        s = mix(vec3(l), s, 1.12);
        s = s*.985 + vec3(.010,.011,.014)*(1. - s);
        float k = floor(time*24.);
        vec2 px = uv*resolution + vec2(fract(k*.137), fract(k*.271))*197.;
        float g = grain(px/1.35)*.7 + fg(px + 5.)*.3 - .5;
        s += g*.050*(1. - .65*l)*smoothstep(0., .12, l + .04);
        outputColor = vec4(pow(max(s, 0.), vec3(2.2)), inputColor.a);
      }`,
      { uniforms: new Map<string, Uniform>([
        ['exposure', new Uniform(1)],
        ['hush', new Uniform(1)],
        ['panel', new Uniform(0)],
        ['foot', new Uniform(0)],
        ['flood', new Uniform(new Vector4(0.5, 0.5, 0, 1))],
      ]) },
    )
  }
  set hush(v: number) {
    this.uniforms.get('hush')!.value = v
  }
  /** Засветка: место на экране, сила, спад. */
  flood(x: number, y: number, power: number, fall: number) {
    this.uniforms.get('flood')!.value.set(x, y, power, fall)
  }
  set panel(v: number) {
    this.uniforms.get('panel')!.value = v
  }
  set foot(v: number) {
    this.uniforms.get('foot')!.value = v
  }
  set exposure(v: number) {
    this.uniforms.get('exposure')!.value = v
  }
}
