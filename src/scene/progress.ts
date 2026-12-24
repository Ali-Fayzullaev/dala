export const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
/** Плавная ступень, порядок границ любой не бывает: a < b. */
export const step = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/** До какого p сейчас построен день. Растёт с каждым этапом. */
export const P_END = 0.28

/** Единственный источник прогресса дня. Пишет ScrollTrigger, читает сцена. */
export const day = { p: 0 }
/** Курсор в координатах экрана от -1 до 1. on гаснет, когда курсора нет. */
export const pointer = { x: 0, y: -0.4, on: 0 }
