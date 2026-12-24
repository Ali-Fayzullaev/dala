/**
 * Следит за частотой кадров и просит уровень качества: 0 полное, last самое лёгкое.
 * Вниз — после двух медленных замеров подряд. Вверх — когда долго всё ровно: это проба,
 * и если она не удалась, следующая будет позже, а после трёх неудач проб больше нет.
 */
export function createPacer(set: (level: number) => void, last = 2) {
  let level = 0
  let frames = 0
  let sum = 0
  // первые секунды браузер ещё занят загрузкой
  let rest = 3
  let slow = 0
  let good = 0
  let hold = 8
  let fails = 0
  let trial = false
  let before = 0
  let useless = 0
  const go = (n: number, pause = 1) => {
    level = n
    rest = pause
    slow = good = 0
    set(n)
  }
  return (dt: number) => {
    // дважды убедились, что лёгкая сцена не помогает: больше не трогаем
    if (useless > 1) return
    // свёрнутая вкладка и одиночные паузы не считаются
    if (dt > 0.25) {
      frames = sum = 0
      rest = Math.max(rest, 0.5)
      return
    }
    if (rest > 0) return void (rest -= dt)
    frames++
    sum += dt
    if (sum < 1.6) return
    const fps = frames / sum
    frames = sum = 0
    if (fps < 50) {
      good = 0
      if (++slow < 2 && !trial && fps > 25) return
      if (trial) {
        fails++
        hold *= 2.5
        trial = false
      }
      if (level === 0) before = fps
      if (level < last) go(level + 1)
      // лёгкая сцена не быстрее полной: дело не в ней (режим экономии, другая программа), возвращаем красоту
      else if (fps < before * 1.12) {
        useless++
        go(0, 30)
      }
      return
    }
    slow = 0
    good = fps < 57 ? 0 : good + 1.6
    if (trial && good > 6) trial = false
    if (level > 0 && fails < 3 && good >= hold) {
      go(level - 1)
      trial = true
    }
  }
}
