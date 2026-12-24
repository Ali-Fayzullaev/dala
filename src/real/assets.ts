import { ClampToEdgeWrapping, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, Texture } from 'three'
import { expect, fetchBlob, mark } from './load'

export type Pictures = Record<string, Texture>
const ready = new Map<string, Promise<Texture>>()
/** Повторяются по кругу: земля, войлок, ковры. */
const TILED = new Set(['ground', 'thicket'])

async function open(name: string, small: boolean, part?: string) {
  const blob = await fetchBlob(`/real/${name}${small ? '-s' : ''}.webp`, part)
  const image = await createImageBitmap(blob, { imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
  const t = new Texture(image)
  t.flipY = false
  t.premultiplyAlpha = false
  t.colorSpace = NoColorSpace
  t.generateMipmaps = true
  t.minFilter = LinearMipmapLinearFilter
  t.magFilter = LinearFilter
  t.wrapS = t.wrapT = TILED.has(name) ? RepeatWrapping : ClampToEdgeWrapping
  t.anisotropy = TILED.has(name) ? 8 : 1
  t.needsUpdate = true
  return t
}

/** Файл с числами: звёзды и точки. */
export const loadData = (name: string) => fetchBlob(`/real/${name}`).then((b) => b.arrayBuffer())

/** Картинки сцены. Общие между сценами скачиваются один раз. weights: примерный вес для линии загрузки. */
export async function loadPictures<K extends string>(names: Record<K, number>, small: boolean, track = false) {
  const list = Object.entries(names) as [K, number][]
  if (track) list.forEach(([n, w]) => expect(n, w))
  const got = await Promise.all(
    list.map(async ([n]) => {
      if (!ready.has(n)) ready.set(n, open(n, small, track ? n : undefined))
      const t = await ready.get(n)!
      if (track) mark(n, 1)
      return [n, t] as const
    }),
  )
  return Object.fromEntries(got) as Record<K, Texture>
}
export function dropPictures() {
  ready.forEach((p) => void p.then((t) => t.dispose()).catch(() => {}))
  ready.clear()
}
