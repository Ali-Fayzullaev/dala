import { day, replay, step } from './progress'

/** Шум заданной длины, края сведены: петля не щёлкает. */
function noise(ctx: AudioContext, sec: number, make: (white: number, i: number) => number) {
  const n = Math.floor(ctx.sampleRate * sec)
  const fade = Math.floor(ctx.sampleRate * 0.5)
  const raw = new Float32Array(n + fade)
  for (let i = 0; i < raw.length; i++) raw[i] = make(Math.random() * 2 - 1, i)
  const b = ctx.createBuffer(1, n, ctx.sampleRate)
  const d = b.getChannelData(0)
  for (let i = 0; i < n; i++) d[i] = i < fade ? raw[i]! * Math.sqrt(i / fade) + raw[n + i]! * Math.sqrt(1 - i / fade) : raw[i]!
  return b
}

/** Ветер и костёр. Оба собраны из шума прямо в браузере, файлов нет. */
export function createSound() {
  const ctx = new AudioContext()
  const master = ctx.createGain()
  master.gain.value = 0
  master.connect(ctx.destination)
  const loop = (b: AudioBuffer, to: AudioNode) => {
    const s = ctx.createBufferSource()
    s.buffer = b
    s.loop = true
    s.connect(to)
    s.start()
  }
  const gain = (to: AudioNode, v = 0) => {
    const g = ctx.createGain()
    g.gain.value = v
    g.connect(to)
    return g
  }
  const filter = (type: BiquadFilterType, f: number, q: number, to: AudioNode) => {
    const b = ctx.createBiquadFilter()
    b.type = type
    b.frequency.value = f
    b.Q.value = q
    b.connect(to)
    return b
  }
  // ветер: низкий гул и шелест травы
  let last = 0
  const brown = noise(ctx, 11, (w) => (last = (last + 0.02 * w) / 1.02) * 3.4)
  const wind = gain(master)
  const body = filter('lowpass', 420, 0.6, wind)
  loop(brown, body)
  const rustle = gain(master)
  const grass = filter('bandpass', 2600, 0.5, rustle)
  loop(noise(ctx, 7, (w) => w * 0.5), grass)
  // костёр: ровное дыхание и редкие щелчки
  const fire = gain(master)
  loop(brown, filter('bandpass', 190, 0.8, gain(fire, 1.4)))
  let snap = 0
  const crackle = noise(ctx, 9, (w) => {
    if (Math.random() < 9 / ctx.sampleRate) snap = 0.25 + Math.random() * 0.75
    snap *= 0.9965
    return w * snap * snap
  })
  loop(crackle, filter('highpass', 1100, 0.4, gain(fire, 0.9)))

  const tune = () => {
    const t = ctx.currentTime
    const p = replay.on ? 0.55 : day.p
    // порывы неровные, поэтому три медленные волны
    const gust = 0.55 + 0.25 * Math.sin(t * 0.37) + 0.14 * Math.sin(t * 0.83 + 1) + 0.06 * Math.sin(t * 1.9)
    const inside = replay.on ? 0 : step(0.9, 0.93, p)
    const calm = 1 - 0.55 * step(0.6, 0.72, p)
    const set = (a: AudioParam, v: number) => a.setTargetAtTime(v, t, 0.25)
    set(wind.gain, 0.5 * gust * calm * (1 - 0.6 * inside))
    set(body.frequency, 260 + 420 * gust * (1 - 0.7 * inside))
    set(rustle.gain, 0.055 * gust * gust * (1 - step(0.55, 0.62, p)))
    set(fire.gain, replay.on ? 0 : 0.55 * step(0.838, 0.87, p) * (0.45 + 0.55 * step(0.86, 0.94, p)))
  }
  let timer = 0
  return {
    play(on: boolean) {
      clearInterval(timer)
      if (on) {
        void ctx.resume()
        tune()
        timer = window.setInterval(tune, 120)
      }
      master.gain.setTargetAtTime(on ? 0.8 : 0, ctx.currentTime, 0.3)
      if (!on) window.setTimeout(() => master.gain.value < 0.02 && void ctx.suspend(), 1800)
    },
    dispose() {
      clearInterval(timer)
      void ctx.close()
    },
  }
}
