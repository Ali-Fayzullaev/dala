import { Effect, EffectAttribute } from 'postprocessing'
import { Uniform, Vector2, Vector3, Vector4 } from 'three'

/** Лучи: свет неба вокруг солнца тянется через просветы травы и букв. */
export class RaysEffect extends Effect {
  constructor() {
    super(
      'Rays',
      /* glsl */ `
      uniform vec2 sun; uniform vec3 tint; uniform float power;
      float n21(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor){
        vec3 col = inputColor.rgb;
        if(power > .001){
          vec2 d = (sun - uv);
          float j = n21(uv*resolution);
          float s = 0., wsum = 0.;
          for(int i=0;i<28;i++){
            float f = (float(i)+j)/28.;
            vec2 p = uv + d*f*.92;
            float w = 1. - f*.55;
            vec2 q = (p - sun)*vec2(aspect, 1.);
            float open = step(.99995, readDepth(p)) * exp(-dot(q,q)*9.);
            s += open*w; wsum += w;
          }
          float near_ = exp(-length(d*vec2(aspect,1.))*1.25);
          col += tint * (s/wsum) * power * near_;
        }
        outputColor = vec4(col, inputColor.a);
      }`,
      {
        attributes: EffectAttribute.DEPTH,
        uniforms: new Map<string, Uniform>([
          ['sun', new Uniform(new Vector2(0.5, 0.5))],
          ['tint', new Uniform(new Vector3(1, 1, 1))],
          ['power', new Uniform(0)],
        ]),
      },
    )
  }
  get sun() {
    return this.uniforms.get('sun')!.value as Vector2
  }
  get tint() {
    return this.uniforms.get('tint')!.value as Vector3
  }
  set power(v: number) {
    this.uniforms.get('power')!.value = v
  }
}

/** Круги по воде в миг, когда камера проходит поверхность. */
export class RippleEffect extends Effect {
  constructor() {
    super(
      'Ripple',
      /* glsl */ `
      uniform float power, phase;
      void mainUv(inout vec2 uv){
        if(power < .001) return;
        vec2 d = (uv - vec2(.5, .46))*vec2(aspect, 1.);
        float r = length(d) + .001;
        float w = sin(r*26. - phase*34.)*.6 + sin(r*47. - phase*52. + 1.3)*.3;
        float lens = 1. - smoothstep(.0, 1.25, r);
        uv += d/r*w*power*.030*(.35 + lens)*smoothstep(0., .12, r)/vec2(aspect, 1.);
      }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor){ outputColor = inputColor; }`,
      { uniforms: new Map<string, Uniform>([['power', new Uniform(0)], ['phase', new Uniform(0)]]) },
    )
  }
  set power(v: number) {
    this.uniforms.get('power')!.value = v
  }
  set phase(v: number) {
    this.uniforms.get('phase')!.value = v
  }
}

/** Последний слой: мягкое плечо в светах, фактура бумаги или плёнки, лёгкая виньетка. */
export class GradeEffect extends Effect {
  constructor() {
    super(
      'Grade',
      /* glsl */ `
      /* подложка под текст: цвет и сила; на узком экране ложится снизу, на широком слева */
      uniform vec4 panel;
      float g21(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor){
        vec3 c = max(inputColor.rgb, 0.);
        /* до .7 цвет не трогаем, выше плавно прижимаем к белому */
        vec3 x = max(c - .7, 0.);
        c = min(c, .7) + .3*(1.-exp(-x/.3));
        vec3 s = pow(c, vec3(1./2.2));
        vec2 px = uv*resolution;
        float l = dot(s, vec3(.3,.59,.11));
        s += (g21(px + fract(time)*61.) - .5)*.022;
        s = mix(s, s*s*(3.-2.*s), .42);
        s = mix(vec3(l), s, 1.13);
        float away = aspect < 1. ? smoothstep(.30, .74, uv.y) : smoothstep(.12, .58, uv.x);
        s = mix(s, panel.rgb, panel.a*(1. - away));
        s *= mix(vec3(.97,.99,1.03), vec3(1.02,1.,.97), smoothstep(.2,.8,l));
        s += (g21(px*1.7+3.) - .5)/255.;
        vec2 q = uv - .5;
        s *= 1. - dot(q,q)*.42;
        outputColor = vec4(pow(max(s, 0.), vec3(2.2)), inputColor.a);
      }`,
      { uniforms: new Map<string, Uniform>([['panel', new Uniform(new Vector4(0.13, 0.05, 0.14, 0))]]) },
    )
  }
  get panel() {
    return this.uniforms.get('panel')!.value as Vector4
  }
}
