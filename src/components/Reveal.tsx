import { useLayoutEffect, useRef, type ElementType, type ReactNode } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

/**
 * Reveals every descendant marked with data-reveal as it scrolls into view.
 * Content is visible by default; animation only runs when motion is allowed.
 */
export default function Reveal({ children, as: Tag = 'div', className = '', id }: { children: ReactNode; as?: ElementType; className?: string; id?: string }) {
  const ref = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    if (!ref.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const ctx = gsap.context(() => {
      const items = gsap.utils.toArray<HTMLElement>('[data-reveal]')
      items.forEach((el) => {
        gsap.from(el, {
          y: 48,
          opacity: 0,
          filter: 'blur(8px)',
          duration: 1.1,
          ease: 'expo.out',
          delay: Number(el.dataset.reveal || 0) * 0.08,
          scrollTrigger: { trigger: el, start: 'top 88%', once: true },
        })
      })
    }, ref)
    return () => ctx.revert()
  }, [])
  return (
    <Tag ref={ref} id={id} className={className}>
      {children}
    </Tag>
  )
}
