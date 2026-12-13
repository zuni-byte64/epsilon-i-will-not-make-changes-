import { useLayoutEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import gsap from 'gsap'
import { EVENT } from '../config/event'
import Countdown from '../components/Countdown'
import { sceneBus } from '../three/bus'
import { sound } from '../lib/sound'

const Split = ({ text, className = '' }: { text: string; className?: string }) => (
  <span className={`inline-block overflow-hidden whitespace-nowrap pb-[0.08em] align-bottom ${className}`} aria-label={text}>
    {[...text].map((c, i) => (
      <span key={i} data-char aria-hidden className="inline-block will-change-transform">
        {c === ' ' ? ' ' : c}
      </span>
    ))}
  </span>
)

export default function Hero() {
  const root = useRef<HTMLElement>(null)

  useLayoutEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let cleanup = () => {}
    const ctx = gsap.context(() => {
      // Wait for the intro gate: the reveal plays when the visitor enters.
      const seen = (() => { try { return sessionStorage.getItem('eps-intro') === '1' } catch { return true } })()
      const tl = gsap.timeline({ delay: seen ? 0.2 : 0.5, paused: !seen, defaults: { ease: 'expo.out' } })
      if (!seen) {
        const play = () => tl.play()
        window.addEventListener('eps-intro-entered', play, { once: true })
        cleanup = () => window.removeEventListener('eps-intro-entered', play)
      }
      tl.from('[data-hero-logo]', { y: 40, opacity: 0, filter: 'blur(10px)', duration: 1.4 })
        .from('[data-char]', { yPercent: 110, rotate: 8, opacity: 0, duration: 1.3, stagger: 0.035 }, '-=1.0')
        .from('[data-hero-fade]', { y: 24, opacity: 0, filter: 'blur(6px)', duration: 1, stagger: 0.08 }, '-=0.9')
      gsap.to('[data-hero-scroll]', {
        yPercent: -18,
        opacity: 0.2,
        ease: 'none',
        scrollTrigger: { trigger: root.current, start: 'top top', end: 'bottom top', scrub: true },
      })
    }, root)
    return () => {
      cleanup()
      ctx.revert()
    }
  }, [])

  const perturb = (clientX?: number, clientY?: number) => {
    const x = clientX === undefined ? (Math.random() - 0.5) : (clientX / window.innerWidth) * 2 - 1
    const y = clientY === undefined ? (Math.random() - 0.5) : -((clientY / window.innerHeight) * 2 - 1)
    sceneBus.perturb(x, y)
    sound.play('portal')
  }

  return (
    <section
      ref={root}
      id="top"
      className="relative flex min-h-[100svh] flex-col justify-end overflow-hidden px-5 pb-8 pt-28 md:px-8 md:pb-10"
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('a, button')) return
        perturb(e.clientX, e.clientY)
      }}
      data-cursor="PERTURB"
    >
      <div data-hero-scroll className="mx-auto w-full max-w-7xl">
        <p data-hero-fade className="label-mono mb-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-mist/80">
          <span className="text-accent">{EVENT.edition}</span>
          <span className="h-px w-8 bg-bone/30" />
          <span>{EVENT.theme}</span>
        </p>

        <h1 className="font-display font-semibold uppercase leading-[0.88] tracking-[-0.03em]" aria-label="Epsilon VII">
          <img
            data-hero-logo
            src={`${import.meta.env.BASE_URL}brand/epsilon-logo.svg`}
            alt=""
            aria-hidden
            width={755}
            height={200}
            draggable={false}
            className="block h-auto w-[min(78vw,44rem)] select-none drop-shadow-[0_0_40px_rgba(217,71,106,0.25)]"
          />
          <Split text="VII" className="block text-[clamp(3.4rem,16vw,14.5rem)] text-bone" />
        </h1>

        <div className="mt-8 grid gap-8 md:mt-10 md:grid-cols-12 md:items-end">
          <div className="md:col-span-5">
            <p data-hero-fade className="max-w-md text-lg leading-relaxed text-mist/85">
              Seven modules. Three days. Teams of four to seven. One tiny change — and an entirely different universe.
            </p>
            <div data-hero-fade className="mt-7 flex flex-wrap gap-3">
              <Link to="/register" className="btn-accent" data-cursor="ENTER">
                Register Now <span aria-hidden>→</span>
              </Link>
              <Link to="/modules" className="btn-ghost">
                Explore modules
              </Link>
            </div>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-6 md:col-span-7">
            <div>
              <p data-hero-fade className="label-mono text-[0.62rem] text-mist/60">Dates</p>
              <p data-hero-fade className="mt-2 font-display text-2xl font-medium xl:text-3xl">{EVENT.dates.label}</p>
              <p data-hero-fade className="mt-1 text-sm text-mist/60">{EVENT.venue}</p>
            </div>
            <div data-hero-fade>
              <Countdown to={EVENT.countdownTarget} />
            </div>
          </div>
        </div>

        <div data-hero-fade className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-bone/10 pt-5">
          <button
            type="button"
            onClick={() => perturb()}
            className="label-mono group flex items-center gap-3 text-[0.62rem] text-mist/70 hover:text-accent"
          >
            <span className="grid h-7 w-7 place-items-center rounded-full border border-current transition-transform duration-700 group-hover:rotate-180">↻</span>
            Tap anywhere to perturb the system · Δx₀ = 0.01
          </button>
          <p className="label-mono hidden text-[0.6rem] text-mist/40 md:block">σ = 10 · ρ = 28 · β = 8⁄3 — Lorenz attractor, live</p>
        </div>
      </div>
    </section>
  )
}
