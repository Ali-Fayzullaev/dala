import { Effect, EffectAttribute } from 'postprocessing'
import { Uniform, Vector2, Vector3 } from 'three'
import type { VariantId } from './variants'

/** Мазок: анизотропный Кувахара. Кисть вытянута вдоль формы, края остаются чистыми. */
export class BrushEffect extends Effect {
  constructor(radius: number) {
    super(
      'Brush',
      /* glsl */ `
      uniform float radius;
      float lm(vec3 c){ return dot(sqrt(max(c, 0.)), vec3(.3,.59,.11)); }
      vec3 tap(vec2 p){ return min(textureLod(inputBuffer, p, 0.).rgb, vec3(4.)); }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor){
        vec2 px = texelSize * (resolution.y / 768.);
        /* направление формы */
        vec2 e = px*2.;
        float tl=lm(tap(uv+vec2(-e.x,e.y))), tc=lm(tap(uv+vec2(0.,e.y))), tr=lm(tap(uv+e));
        float ml=lm(tap(uv+vec2(-e.x,0.))), mr=lm(tap(uv+vec2(e.x,0.)));
        float bl=lm(tap(uv-e)), bc=lm(tap(uv+vec2(0.,-e.y))), br=lm(tap(uv+vec2(e.x,-e.y)));
        vec2 g = vec2(tr+2.*mr+br-tl-2.*ml-bl, tl+2.*tc+tr-bl-2.*bc-br);
        float m = length(g);
        vec2 t = m > .012 ? vec2(-g.y, g.x)/m : normalize(vec2(1., .22));
        float an = clamp(m*2.2, .25, 1.);
        vec2 a1 = t*radius*(1.+an*.9), a2 = vec2(-t.y, t.x)*radius/(1.+an*.8);
        vec4 acc = vec4(0.);
        vec3 c0 = min(inputColor.rgb, vec3(4.));
        for(int s=0;s<8;s++){
          vec3 mean = c0*.6, sq = c0*c0*.6; float w = .6;
          for(int r=1;r<=3;r++){
            float fr = float(r)/3.;
            for(int k=-1;k<=1;k++){
              float a = (float(s) + float(k)*.36)*.785398;
              vec3 c = tap(uv + (a1*cos(a) + a2*sin(a))*fr*px);
              float q = 1. - fr*.45;
              mean += c*q; sq += c*c*q; w += q;
            }
          }
          mean /= w; sq = abs(sq/w - mean*mean);
          float v = (sq.r+sq.g+sq.b)/(dot(mean,mean)+.02);
          float k = 1./(1. + pow(v*260., 3.2));
          acc += vec4(mean*k, k);
        }
        outputColor = vec4(mix(c0, acc.rgb/max(acc.a, 1e-5), step(1e-5, acc.a)), inputColor.a);
      }`,
      { attributes: EffectAttribute.CONVOLUTION, uniforms: new Map([['radius', new Uniform(radius)]]) },
    )
  }
}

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

/** Последний слой: мягкое плечо в светах, фактура бумаги или плёнки, лёгкая виньетка. */
export class GradeEffect extends Effect {
  constructor(id: VariantId) {
    super(
      'Grade',
      /* glsl */ `
      float g21(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      float gvn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(g21(i),g21(i+vec2(1,0)),f.x), mix(g21(i+vec2(0,1)),g21(i+vec2(1,1)),f.x), f.y); }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor){
        vec3 c = max(inputColor.rgb, 0.);
        /* до .7 цвет не трогаем, выше плавно прижимаем к белому */
        vec3 x = max(c - .7, 0.);
        c = min(c, .7) + .3*(1.-exp(-x/.3));
        vec3 s = pow(c, vec3(1./2.2));
        vec2 px = uv*resolution;
        float l = dot(s, vec3(.3,.59,.11));
      #if V == 1
        /* зерно холста */
        float weave = (gvn(px*vec2(.55,.12)) + gvn(px*vec2(.12,.55)))*.5 - .5;
        s *= 1. + weave*.03;
        s += (gvn(px*.018)-.5)*.018;
        s = mix(vec3(l), s, 1.10);
        s = mix(s, s*s*(3.-2.*s), .22);
      #elif V == 2
        float grain = g21(floor(px)) - .5;
        float ink = gvn(px*.8) - .5;
        s += (grain*.030 + ink*.026)*(1.1 - l*.6);
        s = mix(vec3(l), s, 1.06);
        s = mix(s, s*s*(3.-2.*s), .12);
      #else
        s += (g21(px + fract(time)*61.) - .5)*.022;
        s = mix(s, s*s*(3.-2.*s), .42);
        s = mix(vec3(l), s, 1.13);
        s *= mix(vec3(.97,.99,1.03), vec3(1.02,1.,.97), smoothstep(.2,.8,l));
      #endif
        s += (g21(px*1.7+3.) - .5)/255.;
        vec2 q = uv - .5;
        s *= 1. - dot(q,q)*VIG;
        outputColor = vec4(pow(max(s, 0.), vec3(2.2)), inputColor.a);
      }`,
      { defines: new Map([['V', String(id)], ['VIG', id === 3 ? '.42' : id === 1 ? '.26' : '.12']]) },
    )
  }
}
