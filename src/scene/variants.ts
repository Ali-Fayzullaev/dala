export type VariantId = 1 | 2 | 3

/** Рельеф ближней долины. Те же числа уходят в шейдеры, поэтому трава стоит точно на земле. */
export type Terrain = { roll: number; side: number; start: number; crest: number; drop: number }

export type Variant = {
  id: VariantId
  name: string
  terrain: Terrain
  /** Угол солнца по горизонту в градусах: 0 прямо по курсу, плюс вправо. */
  azimuth: number
  /** Высота солнца в градусах на p = 0, 0.06, 0.12, 0.20, 0.28 */
  sun: [number, number, number, number, number]
  letters: { x: number; y: number; z: number; height: number }
  multisampling: number
}

export const VARIANTS: Record<VariantId, Variant> = {
  1: {
    id: 1,
    name: 'Гуашь',
    terrain: { roll: 1.7, side: 26, start: 9, crest: 11, drop: 16 },
    azimuth: 17,
    sun: [5.6, 8.4, 12.5, 25, 34],
    letters: { x: -58, y: 13, z: -470, height: 88 },
    multisampling: 4,
  },
  2: {
    id: 2,
    name: 'Плакат',
    terrain: { roll: 3.1, side: 34, start: 10, crest: 15, drop: 18 },
    azimuth: 0,
    sun: [6.6, 9.8, 14, 30, 38],
    letters: { x: 0, y: 12, z: -450, height: 100 },
    multisampling: 4,
  },
  3: {
    id: 3,
    name: 'Ковыль',
    terrain: { roll: 0.9, side: 9, start: 3.2, crest: 5, drop: 8 },
    azimuth: -13,
    sun: [3.4, 6, 10.5, 27, 36],
    letters: { x: 62, y: 1, z: -520, height: 112 },
    multisampling: 4,
  },
}

export const toVariant = (v: string | string[] | undefined): VariantId => (v === '2' ? 2 : v === '3' ? 3 : 1)
