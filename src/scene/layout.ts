/** Карта долины в метрах. Камера летит в сторону -z. */
export const WATER = -6.5
/** Бугор, по которому на рассвете идёт табун. */
export const RIDGE = { x: -14, z: -36 }
/** Сурчина: низкий холмик без травы, на нём сидит заяц. */
export const MOUND = { x: -7.4, z: -106.5 }
/** Поляна, где собирают юрту. */
export const GLADE = { x: 7, z: -197 }
/** Озеро: центр и полуоси. */
export const LAKE = { x: 6, z: -478, rx: 260, rz: 86 }
/** Коса с лагерем у воды: сюда приходит ночь. */
export const CAMP = { x: 30, z: -476 }
/** Костёр на берегу */
export const FIRE = { x: 18.2, z: -473.8 }
/** Юрта, в которую входит камера в конце, и куда смотрит её дверь (радианы, 0 — к зрителю). */
export const HOME = { x: 29, z: -482, turn: -0.62 }
/** Островок отдельной юрты у воды */
const ISLET = { x: 7, z: -487 }
/** Лошадь спит снаружи у двери, головой к костру */
export const SLEEPER = { x: 23, z: -479.6, yaw: -1.95 }
export type Yurt = { x: number; z: number; turn: number; s: number }
/** Стоящие юрты: у рассветной тропы, вокруг поляны и на косе. turn — куда смотрит дверь, 0 к зрителю. */
export const YURTS: Yurt[] = [
  { x: 19.5, z: -45, turn: -0.45, s: 1 },
  { x: 28.5, z: -50, turn: -0.75, s: 0.94 },
  { x: 27, z: -217, turn: -0.5, s: 1 },
  { x: -25, z: -222, turn: 0.7, s: 1.04 },
  { x: 40, z: -208, turn: -0.9, s: 0.95 },
  { ...HOME, s: 1.08 },
  { x: 43, z: -491, turn: -0.5, s: 1.1 },
  { ...ISLET, turn: -0.2, s: 0.94 },
]
/** Отмель: по ней на закате скачет табун. */
export const SHOAL = { x: 3, z: -423.5, depth: 0.32 }
export const BOAT = { x: 2.2, z: -480.6, turn: 0.95 }
export const COWS = [
  { x: -12.5, z: -203, yaw: 1.95, s: 1 },
  { x: -19, z: -209, yaw: -2.2, s: 0.95 },
]
export const WORD = { x: 62, y: 1, z: -520, height: 112 }
/** Азимуты восхода и заката: под ними в горах седловины. */
export const SUNRISE = -13
export const SUNSET = 11
