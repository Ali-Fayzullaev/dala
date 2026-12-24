import { HalfFloatType, WebGLRenderTarget, type Object3D, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three'

/** Что сцена говорит плёнке: выдержка и сила затемнения под первой фразой. */
export type Look = { exposure: number; hush?: number; /** Тень под формой слева. */ panel?: number; /** Тень под ценами и под строкой о тигре. */ foot?: number; /** Куда светит камера во время вылета. */ sun?: [number, number, number] }
export type Shot = {
  scene: Scene
  aim(p: number, time: number, dt: number): Look
  /** Перед основным кадром: отражение в воде. */
  before?(gl: WebGLRenderer): void
  resize?(w: number, h: number): void
  setLevel?(n: number): void
  dispose(): void
}

/** Шейдеры собираются в фоне, потом предметы по одному рисуются в крошечный буфер: видеокарта получает всё порциями. */
export async function warm(gl: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, tell: (k: number) => void = () => {}, alive = () => true) {
  const target = new WebGLRenderTarget(4, 4, { type: HalfFloatType })
  gl.setRenderTarget(target)
  const ready = gl.compileAsync(scene, camera)
  gl.setRenderTarget(null)
  await ready
  tell(0.6)
  const items: Object3D[] = []
  scene.traverse((o) => 'isMesh' in o && o.visible && items.push(o))
  items.forEach((o) => (o.visible = false))
  let t0 = performance.now()
  for (const [i, o] of items.entries()) {
    if (!alive()) break
    o.visible = true
    gl.setRenderTarget(target)
    gl.render(scene, camera)
    gl.setRenderTarget(null)
    o.visible = false
    tell(0.6 + (0.4 * (i + 1)) / items.length)
    if (performance.now() - t0 > 8) {
      await new Promise(requestAnimationFrame)
      t0 = performance.now()
    }
  }
  items.forEach((o) => (o.visible = true))
  target.dispose()
}
