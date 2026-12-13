import { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { useIsCoarsePointer, usePrefersReducedMotion } from '../lib/motion'

/** A two-part cursor: a precise dot plus a lagging "probability cloud" ring. */
export default function Cursor() {
  const dot = useRef<HTMLDivElement>(null)
  const ring = useRef<HTMLDivElement>(null)
  const label = useRef<HTMLSpanElement>(null)
  const coarse = useIsCoarsePointer()
  const reduced = usePrefersReducedMotion()
  const enabled = !coarse && !reduced

  useEffect(() => {
    if (!enabled || !dot.current || !ring.current) return
    document.documentElement.classList.add('has-custom-cursor')
    const dx = gsap.quickTo(dot.current, 'x', { duration: 0.08, ease: 'power3' })
    const dy = gsap.quickTo(dot.current, 'y', { duration: 0.08, ease: 'power3' })
    const rx = gsap.quickTo(ring.current, 'x', { duration: 0.45, ease: 'power3' })
    const ry = gsap.quickTo(ring.current, 'y', { duration: 0.45, ease: 'power3' })

    const move = (e: PointerEvent) => {
      dx(e.clientX); dy(e.clientY); rx(e.clientX); ry(e.clientY)
    }
    const over = (e: PointerEvent) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>('a, button, [data-cursor], input, select, textarea, label')
      const text = t?.dataset.cursor ?? ''
      const isField = t?.matches('input, select, textarea')
      gsap.to(ring.current, { scale: t ? (text ? 2.6 : isField ? 0.6 : 1.8) : 1, duration: 0.4, ease: 'expo.out' })
      gsap.to(ring.current, { borderColor: t ? 'rgba(217,71,106,0.9)' : 'rgba(236,235,231,0.45)', duration: 0.3 })
      if (label.current) label.current.textContent = text
    }
    const down = () => gsap.to(ring.current, { scale: 0.7, duration: 0.2 })
    const up = () => gsap.to(ring.current, { scale: 1, duration: 0.5, ease: 'elastic.out(1, 0.4)' })
    const leave = () => gsap.to([dot.current, ring.current], { opacity: 0, duration: 0.2 })
    const enter = () => gsap.to([dot.current, ring.current], { opacity: 1, duration: 0.2 })

    window.addEventListener('pointermove', move)
    window.addEventListener('pointerover', over)
    window.addEventListener('pointerdown', down)
    window.addEventListener('pointerup', up)
    document.addEventListener('pointerleave', leave)
    document.addEventListener('pointerenter', enter)
    return () => {
      document.documentElement.classList.remove('has-custom-cursor')
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerover', over)
      window.removeEventListener('pointerdown', down)
      window.removeEventListener('pointerup', up)
      document.removeEventListener('pointerleave', leave)
      document.removeEventListener('pointerenter', enter)
    }
  }, [enabled])

  if (!enabled) return null
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[100]">
      <div
        ref={ring}
        className="fixed top-0 left-0 -mt-5 -ml-5 grid h-10 w-10 place-items-center rounded-full border border-bone/45 mix-blend-difference"
      >
        <span ref={label} className="label-mono text-[0.3rem] tracking-[0.2em] text-accent" />
      </div>
      <div ref={dot} className="fixed top-0 left-0 -mt-[3px] -ml-[3px] h-1.5 w-1.5 rounded-full bg-accent" />
    </div>
  )
}
