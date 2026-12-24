import { BlendFunction, BloomEffect, EffectComposer, EffectPass, RenderPass } from 'postprocessing'
import { BufferGeometry, Float32BufferAttribute, HalfFloatType, Mesh, OrthographicCamera, Scene, ShaderMaterial, WebGLRenderTarget, type Object3D, type PerspectiveCamera, type Texture, type WebGLRenderer } from 'three'
import { day, replay, step } from '@/scene/progress'
import { loadPictures } from './assets'
import { createBackdrop, createLand, createLetters, createMist, createSmoke, createYurts } from './backdrop'
import { createHerd } from './herd'
import { createReal } from './kit'
import { FilmEffect } from './lens'
import { createMeadow } from './meadow'
import { cameraAt, FADE, lightAt, sunDir, sunEl } from './place'

export type Film = Awaited<ReturnType<typeof createFilm>>

/** Рассвет, снятый как в кино. Свой свет, своя камера и своя плёнка, со старым днём встречается только в растворении. */
export async function createFilm(gl: WebGLRenderer, camera: PerspectiveCamera, phone: boolean) {
  const kit = createReal(await loadPictures(phone))
  const scene = new Scene()
  const put = (o: Mesh, order: number) => {
    o.renderOrder = order
    scene.add(o)
    return o
  }
  put(createBackdrop(kit), -10)
  put(createLand(kit), -5)
  const meadow = await createMeadow(kit, phone ? 0.6 : 1)
  scene.add(...meadow.layers)
  const letters = createLetters(kit)
  put(letters.mesh, 5)
  put(createMist(kit, -140, 5, 0.3), 6)
  put(createMist(kit, -98, 3.4, 0.2), 15)
  const yurts = createYurts(kit)
  put(yurts[1]!, 25)
  put(createSmoke(kit, 1), 26)
  put(yurts[0]!, 35)
  put(createSmoke(kit, 0), 36)
  put(createMist(kit, -51.8, 2.6, 0.2), 37)
  const [horses, dust] = createHerd(kit)
  put(horses!, 45)
  put(dust!, 46)
  scene.updateMatrixWorld(true)

  const film = new FilmEffect()
  const bloom = new BloomEffect({ blendFunction: BlendFunction.ADD, mipmapBlur: true, luminanceThreshold: 4, luminanceSmoothing: 2, intensity: 0.16, radius: 0.8, levels: phone ? 6 : 8 })
  const composer = new EffectComposer(gl, { frameBufferType: HalfFloatType, multisampling: 0 })
  const last = new EffectPass(camera, bloom, film)
  composer.addPass(new RenderPass(scene, camera))
  composer.addPass(last)

  // растворение: последний кадр рассвета тает поверх прежней сцены
  const quad = new BufferGeometry()
  quad.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
  const veil = new ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    uniforms: { t: { value: null as Texture | null }, a: { value: 1 } },
    vertexShader: 'varying vec2 v; void main(){ v = position.xy*.5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: 'varying vec2 v; uniform sampler2D t; uniform float a; void main(){ gl_FragColor = vec4(texture2D(t, v).rgb, a);\n#include <colorspace_fragment>\n}',
  })
  const over = new Scene()
  const sheet = new Mesh(quad, veil)
  sheet.frustumCulled = false
  over.add(sheet)
  const flat = new OrthographicCamera()
  let held = false

  const aim = (p: number, time: number) => {
    const s = kit.shared
    const c = cameraAt(p, time)
    const aspect = camera.aspect
    const tall = Math.min(1, Math.max(0, (1.25 - aspect) / 0.7))
    camera.fov = 40 + 16 * tall
    camera.position.set(c.x, c.y, c.z)
    // на узком экране взгляд ближе к солнцу
    camera.rotation.set(c.pitch, -(c.yaw - tall * 0.11), 0, 'YXZ')
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld(true)
    const away = camera.position.z + 160
    letters.fit(aspect, Math.tan((camera.fov * Math.PI) / 360) * aspect * away, c.x + Math.tan(c.yaw - tall * 0.11) * away)
    const l = lightAt(p)
    s.uTime.value = time
    s.uSun.value.set(...sunDir(p))
    s.uAmb.value.set(...l.amb)
    s.uLight.value.set(...l.sun)
    s.uMist.value = l.mist
    s.uLift.value = ((sunEl(p) - 5.8) * Math.PI) / 180
    film.exposure = l.exposure
    film.hush = 1 - step(0.02, 0.07, p)
    meadow.cull(camera.position.z)
  }

  const freeze = (time: number, dt: number) => {
    aim(FADE[0], time)
    last.renderToScreen = false
    composer.render(dt)
    last.renderToScreen = true
    veil.uniforms.t!.value = composer.inputBuffer.texture
    held = true
  }

  return {
    scene,
    /** Сколько рассвета в кадре: 1 только он, 0 его нет. */
    share: () => (replay.on ? 0 : 1 - step(FADE[0], FADE[1], day.p)),
    async prepare(alive: () => boolean) {
      aim(0, 20)
      const target = new WebGLRenderTarget(4, 4, { type: HalfFloatType })
      gl.setRenderTarget(target)
      const ready = gl.compileAsync(scene, camera)
      gl.setRenderTarget(null)
      await ready
      const items: Object3D[] = scene.children.filter((o) => o.visible)
      items.forEach((o) => (o.visible = false))
      for (const o of items) {
        if (!alive()) return
        o.visible = true
        gl.setRenderTarget(target)
        gl.render(scene, camera)
        gl.setRenderTarget(null)
        o.visible = false
        await new Promise(requestAnimationFrame)
      }
      items.forEach((o) => (o.visible = true))
      target.dispose()
      freeze(20, 0.016)
      veil.uniforms.a!.value = 0
      gl.autoClear = false
      gl.render(over, flat)
      gl.autoClear = true
      held = false
    },
    render(time: number, dt: number) {
      held = false
      aim(day.p, time)
      meadow.touch(camera, dt)
      composer.render(dt)
    },
    /** До прежней сцены: снять кадр, который будет таять. */
    hold(time: number, dt: number) {
      if (!held) freeze(time, dt)
    },
    /** После прежней сцены: наложить его. */
    dissolve(a: number) {
      veil.uniforms.a!.value = a
      const auto = gl.autoClear
      gl.autoClear = false
      gl.setRenderTarget(null)
      gl.render(over, flat)
      gl.autoClear = auto
    },
    drop: () => void (held = false),
    resize(w: number, h: number) {
      held = false
      composer.setSize(w, h, false)
    },
    setLevel(n: number) {
      meadow.thin([1, 0.66, 0.4][n]!)
    },
    dispose() {
      composer.dispose()
      meadow.dispose()
      scene.children.forEach((o) => o instanceof Mesh && o.geometry.dispose())
      quad.dispose()
      veil.dispose()
      kit.dispose()
    },
  }
}
