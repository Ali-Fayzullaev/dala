import { Effect } from 'postprocessing'
import { Uniform } from 'three'
import { RADIUS, SHANYRAK } from './shanyrak'

/**
 * Вылет из юрты: в круге шанырака загорается солнце, свет заливает кадр, обод проходит мимо камеры.
 * t от 0 до 1. Работает с яркостью до проявки, поэтому свет ведёт себя как в объективе.
 */
export class GateEffect extends Effect {
  constructor() {
    super(
      'Gate',
      /* glsl */ `
      uniform float t;
      ${SHANYRAK}
      float gh(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      float gn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(gh(i), gh(i+vec2(1,0)), f.x), mix(gh(i+vec2(0,1)), gh(i+vec2(1,1)), f.x), f.y); }
      const float RADIUS = ${RADIUS.toFixed(3)};
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor){
        if(t >= 1.){ outputColor = inputColor; return; }
        /* солнце загорелось, потом полёт с разгоном в просвет над перекрестием */
        float lit = smoothstep(.0, .28, t), fly = smoothstep(.22, .72, t);
        float near_ = 1. - .97*fly*fly*(1.7 - .7*fly);
        float narrow = min(1., aspect/.9), R = RADIUS/near_*narrow;
        vec2 s = (uv - .5)*vec2(aspect, 1.);
        float a = -.20*fly; vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a))*s/R + vec2(0., .27)*smoothstep(0., .8, fly);
        float l = length(q), px = 1.3/(resolution.y*R);
        /* тонкая линия становится круглым брусом */
        float grow = smoothstep(.03, .34, t), w = mix(.0032, .036, grow);
        float rim = abs(l - 1.) - .062, bar = max(shBar(q, w), l - 1.), rw = mix(.003, .023, grow), ray = max(shRay(q, rw), 1.03 - l);
        float line = min(min(abs(l - 1.06), abs(l - .94)) - .0032, min(max(shBar(q, .0032), l - .94), max(max(shRay(q, .003), 1.06 - l), l - 1.62)));
        float hole = 1. - smoothstep(-px, px, l - .94);
        float inBar = hole*smoothstep(px, -px, bar), inRim = smoothstep(px, -px, rim), wood = max(inRim, inBar);
        /* солнце сцены стоит точно в середине круга; сначала помогаем ему разгореться */
        float ls = length(s)/(RADIUS*narrow);
        vec3 gold = vec3(1.,.70,.40);
        float kindle = lit*(1. - smoothstep(.30, .62, t));
        vec3 glow = gold*kindle*(90.*smoothstep(.05*lit + .004, .0, ls) + 7.*lit*exp(-ls*ls*7.) + 1.3*exp(-ls*1.5));
        float flood = smoothstep(.06, .36, t)*(1. + 5.*exp(-pow((t - .55)/.15, 2.)));
        vec3 sky = inputColor.rgb*flood + glow;
        /* купол изнутри: уыки ловят свет круглым боком, войлок между ними почти чёрный */
        float inRay = smoothstep(px, -px, ray), side = clamp(-ray/rw, 0., 1.);
        float grain_ = .7 + .6*gn(vec2(atan(q.x, q.y)*160., l*9.));
        float fall = exp(-(l - 1.)*1.9), open = lit*(1. + 1.5*fly);
        vec3 felt = vec3(.42,.30,.19)*(.55 + .7*gn(q*26.))*fall*.16;
        vec3 pole = vec3(.80,.47,.22)*grain_*(.18 + .82*sqrt(side))*fall*1.25;
        vec3 dome = gold*mix(felt, pole, inRay)*open*1.2;
        dome *= 1. - .75*smoothstep(.0, .05, .05 - (l - 1.062))*step(1.062, l);
        /* дерево против света: тёмная сердцевина, горящая кромка */
        float edge = max(inRim*smoothstep(-.030, .0, rim)*step(l, 1.), inBar*smoothstep(-w*.75, .0, bar));
        float reach = exp(-ls*1.1);
        vec3 beam = vec3(.020,.012,.007)*grain_ + gold*open*edge*(.25 + 2.6*reach) + gold*inRim*step(1., l)*open*.10*grain_;
        beam += glow*.035;
        vec3 c = mix(mix(dome, sky, hole), beam, wood);
        /* свет сам затекает на тёмное вокруг */
        c += gold*open*.05*exp(-ls*.8);
        /* пока темно, видна та же линия, что рисовала загрузка */
        float thin = smoothstep(px, -px, line)*(1. - smoothstep(.03, .20, t));
        c = mix(c*smoothstep(0., .12, t) + vec3(.0030,.0036,.0050)*(1. - smoothstep(0., .14, t)), vec3(1.5,1.2,.86), thin);
        outputColor = vec4(mix(c, inputColor.rgb*(1. + 2.6*(1. - smoothstep(.70, 1., t))), smoothstep(.66, .74, t)) + vec3(1.,.70,.40)*5.5*exp(-pow((t - .665)/.075, 2.))*(.55 + .45*exp(-ls*.35)), inputColor.a);
      }`,
      { uniforms: new Map<string, Uniform>([['t', new Uniform(1)]]) },
    )
  }
  set t(v: number) {
    this.uniforms.get('t')!.value = v
  }
}
