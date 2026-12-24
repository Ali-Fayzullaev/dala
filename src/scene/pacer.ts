/** Следит за частотой кадров. Ниже 50 — просит следующий уровень качества. Обратно не повышает: иначе картинка мигала бы. */
export function createPacer(onSlow: (level: number) => void, start = 0, last = 2) {
  let level = start
  let frames = 0
  let sum = 0
  let rest = 1.5
  return (dt: number) => {
    // свёрнутая вкладка и одиночные паузы не считаются
    if (level >= last || dt > 0.25) return
    if (rest > 0) return void (rest -= dt)
    frames++
    sum += dt
    if (sum < 1.6) return
    if (frames / sum < 50) {
      onSlow(++level)
      rest = 1.5
    }
    frames = sum = 0
  }
}
