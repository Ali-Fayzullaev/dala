export const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
/** Плавная ступень, a < b. */
export const step = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/** До какого p построен день. */
export const P_END = 1
/** Здесь камера проходит сквозь отражение. */
export const CROSS = 0.65

/** Единственный источник прогресса дня. Пишет ScrollTrigger, читает сцена. */
export const day = { p: 0 }
/** Куда ведут ссылки меню */
export const STOPS = { stay: 0.572, book: 0.97 }
/** Какую юрту выбирают в списке цен: в ней ярче загорается свет. */
export const chosen = { i: -1 }
/** Курсор в координатах экрана от -1 до 1. on гаснет, когда курсора нет. */
export const pointer = { x: 0, y: -0.4, on: 0 }
/** «Прожить день ещё раз»: человек сам ведёт солнце. mix 0 обычная прокрутка, 1 ручной день. */
export const replay = { on: false, mix: 0, t: 0.02 }

/** Плавная кривая через точки: без изломов скорости на ключах. */
export function curve(xs: readonly number[], ys: readonly number[], x: number) {
  const n = xs.length
  if (x <= xs[0]!) return ys[0]!
  if (x >= xs[n - 1]!) return ys[n - 1]!
  let i = 0
  while (x > xs[i + 1]!) i++
  // наклон ограничен соседними отрезками: кривая не проскакивает точки
  const slope = (k: number) => {
    if (k === 0 || k === n - 1) return 0
    const a = (ys[k]! - ys[k - 1]!) / (xs[k]! - xs[k - 1]!)
    const b = (ys[k + 1]! - ys[k]!) / (xs[k + 1]! - xs[k]!)
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b)
  }
  const h = xs[i + 1]! - xs[i]!
  const t = (x - xs[i]!) / h
  const t2 = t * t
  const t3 = t2 * t
  return (2 * t3 - 3 * t2 + 1) * ys[i]! + (t3 - 2 * t2 + t) * h * slope(i) + (-2 * t3 + 3 * t2) * ys[i + 1]! + (t3 - t2) * h * slope(i + 1)
}
