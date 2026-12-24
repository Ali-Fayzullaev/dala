'use client'

import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'
import { useEffect } from 'react'
import { P_END, day } from '@/scene/progress'

/** Когда виден каждый текст: появился, стоит, стоит, ушёл. В единицах p. */
const LINES: Record<string, [number, number, number, number]> = {
  dawn: [-1, 0, 0.034, 0.054],
  hint: [-1, 0, 0.02, 0.045],
  morning: [0.165, 0.187, 0.225, 0.243],
  day: [0.3, 0.318, 0.408, 0.428],
  stay: [0.505, 0.53, 0.597, 0.614],
  night: [0.738, 0.755, 0.795, 0.81],
  hearth: [0.93, 0.95, 2, 3],
}
/** На светлом небе меню тёмное, в остальное время светлое. */
const BRIGHT: [number, number][] = [[0.105, 0.475]]

let scroller: Lenis | null = null
/** Плавно перелистывает день до нужного часа. */
export function goTo(p: number) {
  dispatchEvent(new Event('dala:go'))
  const end = document.documentElement.scrollHeight - innerHeight
  scroller?.scrollTo((p / P_END) * end, { duration: 1.2 + 2.6 * Math.abs(p - day.p), easing: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2), lock: false })
}

/** Одна таймлиния на весь день: двигает p и показывает тексты. */
export function useDayScroll() {
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger)
    const touch = matchMedia('(pointer: coarse)').matches
    const lenis = new Lenis({ autoRaf: false, lerp: 0.085 })
    scroller = lenis
    const raf = (t: number) => lenis.raf(t * 1000)
    lenis.on('scroll', ScrollTrigger.update)
    gsap.ticker.add(raf)
    gsap.ticker.lagSmoothing(0)
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: { trigger: 'main', start: 'top top', end: 'bottom bottom', scrub: touch ? 0.5 : true },
      })
      tl.fromTo(day, { p: 0 }, { p: P_END, duration: P_END }, 0)
      const stage = document.querySelector<HTMLElement>('.stage')!
      tl.eventCallback('onUpdate', () => {
        const tone = BRIGHT.some(([a, b]) => day.p > a && day.p < b) ? 'day' : 'dusk'
        if (stage.dataset.tone !== tone) stage.dataset.tone = tone
      })
      document.querySelectorAll<HTMLElement>('[data-line]').forEach((el) => {
        const l = LINES[el.dataset.line!]
        if (!l) return
        const [a, b, c, d] = l
        if (a >= 0) tl.fromTo(el, { autoAlpha: 0 }, { autoAlpha: 1, duration: b - a }, a)
        else gsap.set(el, { autoAlpha: 1 })
        if (c < P_END) tl.fromTo(el, { autoAlpha: 1 }, { autoAlpha: 0, duration: d - c, immediateRender: false }, c)
      })
    })
    return () => {
      gsap.ticker.remove(raf)
      ctx.revert()
      lenis.destroy()
      scroller = null
      day.p = 0
    }
  }, [])
}
