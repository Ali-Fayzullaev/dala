/** Настоящий ход загрузки: байты файлов и собранные шейдеры. Линия шанырака читает load.p. */
type Part = { weight: number; done: number }
/** Файлы рассвета и их вес в мегабайтах: линия знает весь путь с самого начала. */
export const DAWN_FILES = { sky: 0.06, 'mnt-a': 0.62, 'mnt-s0': 0.28, 'grass-a': 0.72, 'grass-s0': 0.36, 'letters-a': 0.16, 'letters-s0': 0.05, 'yurts-a': 0.05, 'yurts-s0': 0.02, 'horses-a': 0.2, 'horses-s0': 0.05, 'steed-a': 0.2, 'steed-s0': 0.06, ground: 0.22 }
const parts = new Map<string, Part>(Object.entries({ code: 0.5, ...DAWN_FILES, shaders: 1.1, scene: 0.15 }).map(([k, weight]) => [k, { weight, done: 0 }]))
export const load = { p: 0, /** Начать вылет из юрты: ставит сцена, зовёт линия загрузки. */ open: () => {} }
const count = () => {
  let all = 0
  let done = 0
  parts.forEach((x) => {
    all += x.weight
    done += x.weight * x.done
  })
  // назад линия не идёт, даже если нашлась новая работа
  load.p = Math.max(load.p, all ? done / all : 0)
}
/** Заявить работу заранее: вес примерно в мегабайтах. */
export function expect(name: string, weight: number) {
  if (!parts.has(name)) parts.set(name, { weight, done: 0 })
}
export function mark(name: string, done: number) {
  const x = parts.get(name)
  if (!x) return
  x.done = Math.min(1, done)
  count()
}

/** Скачать файл и сообщать, сколько уже пришло. */
export async function fetchBlob(url: string, part?: string, size?: number) {
  const r = await fetch(url)
  if (!r.ok || !r.body) throw new Error(`${url}: ${r.status}`)
  if (!part) return r.blob()
  const all = Number(r.headers.get('content-length')) || size || 1
  const reader = r.body.getReader()
  const chunks: BlobPart[] = []
  let got = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value as BlobPart)
    got += value.byteLength
    mark(part, got / all)
  }
  mark(part, 1)
  return new Blob(chunks, { type: r.headers.get('content-type') ?? '' })
}
