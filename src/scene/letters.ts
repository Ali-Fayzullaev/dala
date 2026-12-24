import { BufferGeometry, ExtrudeGeometry, Group, Mesh, Path, Shape, Vector2 } from 'three'
import type { MaterialKit } from './kit'
import type { VariantId } from './variants'

/**
 * Буквы нарисованы вручную, высота 1. У каждого стиля свой рисунок:
 * 1 мягкие массивные, 2 геометрия и A как юрта с дверью, 3 узкие каменные стелы.
 */
type Glyph = { shape: Shape; width: number }

const poly = (pts: [number, number][]) => new Shape(pts.map(([x, y]) => new Vector2(x, y)))

/** D: стойка и дуга. k — насколько дуга квадратная. */
function letterD(w: number, s: number, t: number, k = 0.5523): Glyph {
  const arc = (p: Path, x0: number, x1: number, y0: number, y1: number, cw: boolean) => {
    const cy = (y0 + y1) / 2
    const ry = (y1 - y0) / 2
    const mx = Math.max(x0, x1 - ry * 1.05)
    const rx = x1 - mx
    if (cw) {
      p.moveTo(x0, y0)
      p.lineTo(x0, y1)
      p.lineTo(mx, y1)
      p.bezierCurveTo(mx + rx * k, y1, x1, cy + ry * k, x1, cy)
      p.bezierCurveTo(x1, cy - ry * k, mx + rx * k, y0, mx, y0)
    } else {
      p.moveTo(x0, y0)
      p.lineTo(mx, y0)
      p.bezierCurveTo(mx + rx * k, y0, x1, cy - ry * k, x1, cy)
      p.bezierCurveTo(x1, cy + ry * k, mx + rx * k, y1, mx, y1)
      p.lineTo(x0, y1)
    }
    p.closePath()
  }
  const shape = new Shape()
  arc(shape, 0, w, 0, 1, true)
  const hole = new Path()
  arc(hole, s, w - s, t, 1 - t, false)
  shape.holes.push(hole)
  return { shape, width: w }
}

const letterL = (w: number, s: number, t: number): Glyph => ({
  shape: poly([[0, 0], [w, 0], [w, t], [s, t], [s, 1], [0, 1]]),
  width: w,
})

/** A с перекладиной */
function letterA(w: number, s: number, bar: number, barY: number, flat: number): Glyph {
  const c = w / 2
  const f = flat / 2
  const edge = (y: number) => (c - f) * y
  const inner = (y: number) => s + (c - f - s + s * 0.42) * y
  const y0 = barY
  const y1 = barY + bar
  const topY = Math.min(0.97, (c - s) / (c - f - s + s * 0.42))
  const shape = poly([
    [0, 0],
    [s, 0],
    [inner(y0), y0],
    [w - inner(y0), y0],
    [w - s, 0],
    [w, 0],
    [w - edge(1), 1],
    [edge(1), 1],
  ])
  const hole = new Path([new Vector2(inner(y1), y1), new Vector2(c, topY), new Vector2(w - inner(y1), y1)])
  shape.holes.push(hole)
  return { shape, width: w }
}

/** A как юрта: цельный клин с купольной дверью */
function letterYurt(w: number): Glyph {
  const c = w / 2
  const d = w * 0.155
  const shape = new Shape()
  shape.moveTo(0, 0)
  shape.lineTo(c - 0.075, 1)
  shape.lineTo(c + 0.075, 1)
  shape.lineTo(w, 0)
  shape.lineTo(c + d, 0)
  shape.lineTo(c + d, 0.2)
  shape.absarc(c, 0.2, d, 0, Math.PI, false)
  shape.lineTo(c - d, 0)
  shape.closePath()
  return { shape, width: w }
}

const SETS: Record<VariantId, { glyphs: () => Glyph[]; gaps: [number, number, number]; depth: number; bevel: number }> = {
  1: {
    glyphs: () => [letterD(0.78, 0.25, 0.2), letterA(0.92, 0.265, 0.17, 0.2, 0.3), letterL(0.62, 0.25, 0.21), letterA(0.92, 0.265, 0.17, 0.2, 0.3)],
    gaps: [0.05, 0.05, -0.02],
    depth: 0.24,
    bevel: 0.022,
  },
  2: {
    glyphs: () => [letterD(0.86, 0.29, 0.24), letterYurt(1.04), letterL(0.62, 0.29, 0.24), letterYurt(1.04)],
    gaps: [0.03, 0.04, -0.06],
    depth: 0.2,
    bevel: 0,
  },
  3: {
    glyphs: () => [letterD(0.6, 0.155, 0.13), letterA(0.68, 0.17, 0.11, 0.24, 0.17), letterL(0.5, 0.155, 0.16), letterA(0.68, 0.17, 0.11, 0.24, 0.17)],
    gaps: [0.17, 0.17, 0.09],
    depth: 0.12,
    bevel: 0.006,
  },
}

export function createLetters(kit: MaterialKit) {
  const { id, letters } = kit.variant
  const set = SETS[id]
  const glyphs = set.glyphs()
  const total = glyphs.reduce((s, g, i) => s + g.width + (set.gaps[i] ?? 0), 0)
  const material = kit.make({
    vertexShader: /* glsl */ `varying vec3 vW; varying vec3 vN; varying float vY;
      void main(){ vY = position.y; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz;
        vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `varying vec3 vW; varying vec3 vN; varying float vY; uniform float uVeil;
      void main(){
        vec3 n = normalize(vN);
        vec3 r = normalize(vW - cameraPosition);
        float toSun = pow(max(dot(r, uSun), 0.), 6.);
        float d = dot(n, uSun)*.5 + .5;
        float k = smoothstep(.42,.6,d)*.5 + smoothstep(.6,.85,d)*.5;
      #if V == 1
        float a = fbm(vW.xy*.07);
        vec3 alb = mix(vec3(.105,.085,.125), vec3(.20,.135,.150), smoothstep(.3,.7,a));
        alb *= .8 + .4*fbm2(vW.xy*vec2(.05,.6));
      #elif V == 2
        vec3 alb = vec3(.085,.052,.100);
      #else
        vec3 alb = mix(vec3(.060,.055,.095), vec3(.105,.080,.095), fbm(vW.xy*vec2(.12,.03)));
      #endif
        /* камень стоит против солнца: лицо в тени неба, грани горят */
        vec3 col = alb*(uAmb*(.75+.5*vY) + uLight*(k*1.5 + .10*toSun));
        col += uLight*smoothstep(.55,.95,d)*(1.-abs(n.z))*.55;
        col = air(col, vW, .55);
        /* туман стоит у подножия букв и медленно ходит */
        float low = 1. - smoothstep(.0, .27, vY + (fbm2(vec2(vW.x*.018 + uTime*.03, vY*2.)) - .5)*.34);
        col = mix(col, airColor(r)*1.03, low*uMist*(V == 3 ? .34 : V == 1 ? .36 : .5));
        /* уходя за гребень, слово бледнеет, но остаётся камнем */
        col = mix(col, airColor(r), uVeil*.42);
        gl_FragColor = vec4(col, 1.);
      }`,
    uniforms: { uVeil: { value: 0 } },
  })
  const root = new Group()
  const geos: BufferGeometry[] = []
  let x = -total / 2
  glyphs.forEach((g, i) => {
    const geo = new ExtrudeGeometry(g.shape, {
      depth: set.depth,
      curveSegments: 28,
      bevelEnabled: set.bevel > 0,
      bevelSize: set.bevel,
      bevelThickness: set.bevel,
      bevelOffset: -set.bevel,
      bevelSegments: 3,
    })
    geos.push(geo)
    const mesh = new Mesh(geo, material)
    mesh.position.x = x
    root.add(mesh)
    x += g.width + (set.gaps[i] ?? 0)
  })
  root.position.set(letters.x, letters.y, letters.z)
  root.scale.setScalar(letters.height)
  return {
    root,
    width: total,
    setVeil: (v: number) => (material.uniforms.uVeil!.value = v),
    dispose: () => geos.forEach((g) => g.dispose()),
  }
}
