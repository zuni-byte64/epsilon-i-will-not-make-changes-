import { useEffect } from 'react'
import Lenis from 'lenis'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { usePrefersReducedMotion } from '../lib/motion'

gsap.registerPlugin(ScrollTrigger)

/** Inertia scrolling (Lenis) kept in sync with GSAP ScrollTrigger. */
export default function SmoothScroll() {
  const reduced = usePrefersReducedMotion()
  useEffect(() => {
    if (reduced) return
    const lenis = new Lenis({ duration: 1.15, anchors: { offset: -72 }, smoothWheel: true })
    lenis.on('scroll', ScrollTrigger.update)
    ;(window as Window & { __lenis?: Lenis }).__lenis = lenis
    const raf = (time: number) => lenis.raf(time * 1000)
    gsap.ticker.add(raf)
    gsap.ticker.lagSmoothing(0)
    // Honour a #hash in the URL on first load.
    if (location.hash) setTimeout(() => lenis.scrollTo(location.hash, { offset: -72, immediate: true }), 50)
    return () => {
      gsap.ticker.remove(raf)
      lenis.destroy()
      delete (window as Window & { __lenis?: Lenis }).__lenis
    }
  }, [reduced])
  return null
}
