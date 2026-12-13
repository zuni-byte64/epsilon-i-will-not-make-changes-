import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import BrandMark from './BrandMark'
import { sound } from '../lib/sound'

const ICON = `${import.meta.env.BASE_URL}brand/e-logo.svg`
const SEEN = 'eps-intro'

type Phase = 'loading' | 'gate' | 'launch'

/**
 * Interactive intro, once per browser session:
 *  1. loading — concentric orbits and a LOADING bar (max ~2.4 s);
 *  2. gate    — the Epsilon icon pulses: "Tap to enter";
 *  3. launch  — pressing it starts the intro sound (the tap is the user
 *               gesture browsers require for audio) and the orbits burst
 *               outward as the site is revealed.
 * "Enter without sound" turns sound off instead. Reduced-motion visitors
 * skip the whole intro.
 */
export default function Loader({ ready }: { ready: boolean }) {
  const [show, setShow] = useState(() => {
    if (typeof window === 'undefined') return false
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false
    try {
      return sessionStorage.getItem(SEEN) !== '1'
    } catch {
      return true
    }
  })
  const [phase, setPhase] = useState<Phase>('loading')
  const [progress, setProgress] = useState(0)
  const enterRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!show || phase !== 'loading') return
    const start = performance.now()
    let raf = 0
    const tick = () => {
      const t = (performance.now() - start) / 1800
      const target = ready ? 1 : Math.min(0.85, t)
      setProgress((p) => Math.min(1, p + (target - p) * 0.12 + 0.002))
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    const max = setTimeout(() => setProgress(1), 2400)
    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(max)
    }
  }, [show, ready, phase])

  useEffect(() => {
    if (show && phase === 'loading' && progress >= 0.995) {
      const t = setTimeout(() => setPhase('gate'), 200)
      return () => clearTimeout(t)
    }
  }, [progress, show, phase])

  useEffect(() => {
    if (phase === 'gate') enterRef.current?.focus({ preventScroll: true })
  }, [phase])

  const enter = (withSound: boolean) => {
    if (phase !== 'gate') return
    if (!withSound) sound.setEnabled(false)
    else void sound.unlock() // the tap unlocks audio; the intro sound starts
    setPhase('launch')
    try {
      sessionStorage.setItem(SEEN, '1')
    } catch {
      /* storage unavailable */
    }
    window.dispatchEvent(new Event('eps-intro-entered'))
    setTimeout(() => setShow(false), 1300)
  }

  const launching = phase === 'launch'
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          key="loader"
          role={phase === 'loading' ? 'status' : 'dialog'}
          aria-label={phase === 'loading' ? 'Loading Epsilon VII' : 'Welcome to Epsilon VII'}
          aria-modal={phase !== 'loading' || undefined}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.5 }}
          className="bg-lattice grain fixed inset-0 z-[90] grid place-items-center overflow-hidden bg-void"
          data-testid="intro"
          data-phase={phase}
        >
          {[34, 52, 70, 92].map((s, i) => (
            <motion.div
              key={s}
              aria-hidden
              animate={launching ? { scale: 3.2 + i * 0.6, opacity: 0 } : { scale: 1, opacity: 1 }}
              transition={{ duration: launching ? 1.1 : 0.4, ease: [0.16, 1, 0.3, 1], delay: launching ? i * 0.05 : 0 }}
              className={`absolute aspect-square rounded-full border ${i % 2 ? 'border-dashed border-burgundy/70' : 'border-burgundy/50'}`}
              style={{ width: `min(${s}vmin, ${s * 9}px)`, animation: `spin-slow ${40 + i * 12}s linear infinite ${i % 2 ? 'reverse' : ''}` }}
            />
          ))}

          {/* burst of particles on launch */}
          {launching &&
            Array.from({ length: 18 }, (_, i) => {
              const a = (i / 18) * Math.PI * 2
              return (
                <motion.span
                  key={i}
                  aria-hidden
                  initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
                  animate={{ x: Math.cos(a) * 520, y: Math.sin(a) * 520, opacity: 0, scale: 0.2 }}
                  transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute h-2 w-2 rounded-full bg-accent shadow-[0_0_16px_rgba(217,71,106,0.9)]"
                />
              )
            })}
          {launching && (
            <motion.div
              aria-hidden
              initial={{ opacity: 0 }}
              animate={{ opacity: [0, 0.55, 0] }}
              transition={{ duration: 1.1, times: [0, 0.25, 1] }}
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(217,71,106,0.55),transparent_60%)]"
            />
          )}

          <AnimatePresence mode="wait">
            {phase === 'loading' ? (
              <motion.div key="brand" className="relative text-center" exit={{ opacity: 0, scale: 0.9 }} transition={{ duration: 0.3 }}>
                <BrandMark subtitle center className="text-5xl sm:text-7xl" />
              </motion.div>
            ) : (
              <motion.div
                key="gate"
                className="relative flex flex-col items-center text-center"
                initial={{ opacity: 0, scale: 0.8 }}
                animate={launching ? { opacity: 0, scale: 1.6 } : { opacity: 1, scale: 1 }}
                transition={{ duration: launching ? 0.9 : 0.5, ease: [0.16, 1, 0.3, 1] }}
              >
                <button
                  ref={enterRef}
                  type="button"
                  data-sound="off"
                  data-testid="intro-enter"
                  onClick={() => enter(true)}
                  aria-label="Enter Epsilon VII with sound"
                  className="group relative grid h-36 w-36 place-items-center rounded-full outline-none sm:h-44 sm:w-44"
                >
                  <span aria-hidden className="absolute inset-0 animate-ping rounded-full bg-crimson/25 [animation-duration:2.2s]" />
                  <span aria-hidden className="absolute inset-2 rounded-full border border-accent/50 bg-void/80 shadow-[0_0_60px_-10px_rgba(217,71,106,0.8)] transition-all duration-500 group-hover:scale-105 group-hover:border-accent group-focus-visible:ring-2 group-focus-visible:ring-accent" />
                  <img src={ICON} alt="" draggable={false} className="relative h-16 w-auto select-none transition-transform duration-500 group-hover:rotate-[-12deg] group-hover:scale-110 sm:h-20" />
                </button>
                {/* text hangs below the button so the button sits at the centre of the rings */}
                <div className="absolute left-1/2 top-full flex w-[min(90vw,24rem)] -translate-x-1/2 flex-col items-center">
                <p className="mt-8 font-display text-2xl font-semibold tracking-tight sm:text-3xl">Tap to enter</p>
                <p className="label-mono mt-2 text-[0.6rem] text-mist/60">The 7th Conquest · sound on</p>
                <button
                  type="button"
                  data-sound="off"
                  data-testid="intro-silent"
                  onClick={() => enter(false)}
                  className="label-mono mt-6 rounded-full px-4 py-2 text-[0.58rem] text-mist/60 transition-colors hover:text-bone"
                >
                  Enter without sound
                </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {phase === 'loading' && (
            <div className="absolute bottom-10 left-6 w-[min(22rem,80vw)] sm:bottom-14 sm:left-14">
              <p className="font-display text-2xl font-semibold tracking-tight [animation:flicker_1.6s_infinite]">LOADING…</p>
              <div className="mt-3 h-3 overflow-hidden rounded-md bg-burgundy/25">
                <div className="h-full rounded-md bg-burgundy shadow-[0_0_24px_rgba(122,20,40,0.9)]" style={{ width: `${progress * 100}%` }} />
              </div>
              <p className="label-mono mt-2 text-[0.6rem] text-mist/60">{Math.round(progress * 100)}% · collapsing wavefunction</p>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  )
}
