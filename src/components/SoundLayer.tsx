import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { sound } from '../lib/sound'

const CLICKABLE = 'a[href], button, summary, select, [role="button"], input[type="checkbox"], input[type="radio"]'
const HOVERABLE = 'a[href], button, [role="button"], [data-sound-hover]'

/**
 * Site-wide sound behaviour for the public pages:
 *  - audio starts only after the visitor's first click, tap or key press
 *  - an "Enable sound" button invites that first interaction
 *  - soft click on buttons, a tick on checkboxes, a short sweep when a new
 *    page opens (internal links get the sweep only, not a click as well)
 *  - a very quiet hover blip on links, buttons and cards (mouse only)
 *  - text fields, typing and form navigation never make sounds
 */
export default function SoundLayer() {
  const { pathname } = useLocation()
  const [state, setState] = useState({ on: sound.isEnabled(), unlocked: sound.isUnlocked() })
  const [dismissed, setDismissed] = useState(false)
  const first = useRef(true)

  useEffect(() => {
    const off = sound.subscribe(setState)
    sound.start()
    setState({ on: sound.isEnabled(), unlocked: sound.isUnlocked() })
    const onClick = (e: MouseEvent) => {
      const el = (e.target as HTMLElement | null)?.closest(CLICKABLE)
      if (!el || el.closest('[data-sound="off"]')) return
      if (el instanceof HTMLInputElement) return sound.play('tick')
      if (el instanceof HTMLAnchorElement) {
        const href = el.getAttribute('href') ?? ''
        const internal = el.target !== '_blank' && (href.startsWith('/') || href.startsWith('#/')) && !href.startsWith('//')
        if (internal) return // the page-change sweep plays instead
      }
      sound.play('click')
    }
    const fine = window.matchMedia?.('(hover: hover) and (pointer: fine)')
    let lastHover: Element | null = null
    const onOver = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || (fine && !fine.matches)) return
      const el = (e.target as HTMLElement | null)?.closest(HOVERABLE) ?? null
      if (el === lastHover) return
      lastHover = el
      if (el && !el.closest('[data-sound="off"]') && !el.closest('[data-sound-hover="off"]')) sound.play('hover')
    }
    document.addEventListener('click', onClick, true)
    document.addEventListener('pointerover', onOver, true)
    return () => {
      off()
      document.removeEventListener('click', onClick, true)
      document.removeEventListener('pointerover', onOver, true)
    }
  }, [])

  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    sound.play('nav')
  }, [pathname])

  const show = state.on && !state.unlocked && !dismissed
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0, transition: { delay: 0.6 } }}
          exit={{ opacity: 0, y: 20 }}
          className="fixed bottom-5 left-4 right-4 z-[85] flex items-center justify-between gap-1 sm:right-auto rounded-full border border-accent/40 bg-void/85 p-1 pl-1 shadow-[0_10px_40px_-10px_rgba(217,71,106,0.6)] backdrop-blur-xl sm:left-6"
          data-testid="sound-prompt"
        >
          <button
            type="button"
            data-sound="off"
            onClick={() => void sound.unlock()}
            className="group flex items-center gap-3 rounded-full py-2 pl-3 pr-4 text-left transition-colors hover:bg-crimson/30"
          >
            <span className="relative grid h-8 w-8 place-items-center rounded-full bg-crimson">
              <span className="absolute inset-0 animate-ping rounded-full bg-crimson/50" aria-hidden />
              <svg viewBox="0 0 24 24" className="relative h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M4 9v6h4l5 4V5L8 9H4z" /><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" /></svg>
            </span>
            <span>
              <span className="block whitespace-nowrap text-sm font-semibold">Enable sound</span>
              <span className="label-mono block text-[0.52rem] text-mist/60">Tap to turn it on</span>
            </span>
          </button>
          <button
            type="button"
            data-sound="off"
            onClick={() => {
              sound.setEnabled(false)
              setDismissed(true)
            }}
            className="label-mono shrink-0 whitespace-nowrap rounded-full px-3 py-2 text-[0.55rem] text-mist/60 hover:text-bone"
            aria-label="Keep sound off"
          >
            No thanks
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
