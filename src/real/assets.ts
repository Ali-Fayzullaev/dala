import { ClampToEdgeWrapping, ImageBitmapLoader, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, Texture } from 'three'

const NAMES = ['sky', 'mnt-a', 'mnt-s0', 'grass-a', 'grass-s0', 'letters-a', 'letters-s0', 'yurts-a', 'yurts-s0', 'horses-a', 'horses-s0', 'ground'] as const
export type Pictures = Record<(typeof NAMES)[number], Texture>

/** Текстуры рассвета. Телефон берёт половинный размер. */
export async function loadPictures(small: boolean) {
  const loader = new ImageBitmapLoader()
  loader.setOptions({ imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
  const list = await Promise.all(
    NAMES.map(async (n) => {
      const t = new Texture(await loader.loadAsync(`/real/${n}${small ? '-s' : ''}.webp`))
      t.flipY = false
      t.premultiplyAlpha = false
      t.colorSpace = NoColorSpace
      t.generateMipmaps = true
      t.minFilter = LinearMipmapLinearFilter
      t.magFilter = LinearFilter
      t.wrapS = t.wrapT = n === 'ground' ? RepeatWrapping : ClampToEdgeWrapping
      t.anisotropy = n === 'ground' ? 8 : 1
      t.needsUpdate = true
      return [n, t] as const
    }),
  )
  return Object.fromEntries(list) as Pictures
}
