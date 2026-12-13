import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import BrandMark from './BrandMark'
import SoundToggle from './SoundToggle'

const LINKS = [
  { href: '/about', label: 'About' },
  { href: '/modules', label: 'Modules' },
  { href: '/schedule', label: 'Schedule' },
  { href: '/team', label: 'Team' },
  { href: '/ambassadors', label: 'Ambassadors' },
  { href: '/sponsors', label: 'Sponsors' },
  { href: '/previous-editions', label: 'Previous Editions' },
  { href: '/faq', label: 'FAQ' },
  { href: '/contact', label: 'Contact' },
]

function HomeIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5" />
    </svg>
  )
}

export default function Nav() {
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const { pathname } = useLocation()

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 24)
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])

  useEffect(() => setOpen(false), [pathname])

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : ''
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [open])

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-all duration-500 ${
        scrolled || open ? 'bg-void/75 backdrop-blur-xl border-b border-bone/5' : 'bg-transparent'
      }`}
    >
      <nav aria-label="Main" className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 md:h-20 md:px-8">
        <Link to="/" aria-label="Epsilon VII home" className="shrink-0 text-xl md:text-2xl" onClick={() => setOpen(false)}>
          <BrandMark />
        </Link>

        <ul className="mx-6 hidden items-center gap-5 xl:flex 2xl:gap-8">
          <li>
            <NavLink
              to="/"
              end
              aria-label="Home"
              title="Home"
              data-testid="nav-home"
              className={({ isActive }) => `grid h-8 w-8 place-items-center rounded-full border transition-colors hover:border-accent hover:text-bone ${isActive ? 'border-accent/60 text-bone' : 'border-bone/15 text-mist'}`}
            >
              <HomeIcon />
            </NavLink>
          </li>
          {LINKS.map((l) => (
            <li key={l.href}>
              <NavLink
                to={l.href}
                className={({ isActive }) => `label-mono group relative whitespace-nowrap text-[0.66rem] transition-colors hover:text-bone ${isActive ? 'text-bone' : 'text-mist'}`}
              >
                {({ isActive }) => (
                  <>
                    {l.label}
                    <span className={`absolute -bottom-1.5 left-0 h-px bg-accent transition-all duration-500 group-hover:w-full ${isActive ? 'w-full' : 'w-0'}`} />
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>

        <div className="flex shrink-0 items-center gap-2 md:gap-3">
          <Link
            to="/"
            aria-label="Home"
            title="Home"
            data-testid="nav-home-mobile"
            className="grid h-10 w-10 place-items-center rounded-full border border-bone/15 text-mist transition-colors hover:border-accent hover:text-bone xl:hidden"
          >
            <HomeIcon />
          </Link>
          <SoundToggle />
          <Link to="/register" className="btn-accent hidden whitespace-nowrap !py-2.5 !text-xs sm:inline-flex">
            Register Now
          </Link>
          <button
            type="button"
            className="grid h-10 w-10 place-items-center rounded-full border border-bone/15 xl:hidden"
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? 'Close menu' : 'Open menu'}
            onClick={() => setOpen((o) => !o)}
          >
            <span className="relative block h-3 w-4">
              <span className={`absolute left-0 h-px w-4 bg-bone transition-all ${open ? 'top-1.5 rotate-45' : 'top-0'}`} />
              <span className={`absolute left-0 top-1.5 h-px w-4 bg-bone transition-opacity ${open ? 'opacity-0' : ''}`} />
              <span className={`absolute left-0 h-px w-4 bg-bone transition-all ${open ? 'top-1.5 -rotate-45' : 'top-3'}`} />
            </span>
          </button>
        </div>
      </nav>

      {/* The drawer is rendered on <body>: the header's backdrop blur would otherwise
          trap a position:fixed panel inside the header's own box. */}
      {createPortal(
      <AnimatePresence>
        {open && (
          <>
            <motion.div
              key="backdrop"
              aria-hidden
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setOpen(false)}
              className="fixed inset-0 z-[55] bg-black/60 backdrop-blur-sm xl:hidden"
            />
            <motion.aside
              key="drawer"
              id="mobile-menu"
              aria-label="Menu"
              data-testid="side-menu"
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', stiffness: 320, damping: 34 }}
              className="bg-lattice fixed inset-y-0 right-0 z-[60] flex w-[min(22rem,86vw)] flex-col overflow-y-auto border-l border-bone/10 bg-void shadow-[-30px_0_80px_-20px_rgba(0,0,0,0.8)] xl:hidden"
            >
              <div className="flex items-center justify-between border-b border-bone/10 px-5 py-4">
                <span className="label-mono text-[0.6rem] text-accent">Menu</span>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close menu"
                  className="grid h-10 w-10 place-items-center rounded-full border border-bone/15 text-lg transition-colors hover:border-accent"
                >
                  ✕
                </button>
              </div>
              <ul className="flex-1 px-3 py-3">
                {[{ href: '/', label: 'Home' }, ...LINKS].map((l, i) => (
                  <motion.li key={l.href} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.08 + i * 0.035 }}>
                    <NavLink
                      to={l.href}
                      end={l.href === '/'}
                      onClick={() => setOpen(false)}
                      className={({ isActive }) =>
                        `flex items-center gap-4 rounded-2xl px-3 py-3 font-display text-lg transition-colors hover:bg-bone/[0.04] ${isActive ? 'bg-crimson/20 text-accent' : ''}`
                      }
                    >
                      {l.href === '/' ? (
                        <HomeIcon className="h-4 w-4 text-accent" />
                      ) : (
                        <span className="label-mono w-4 text-[0.55rem] text-accent">{String(i).padStart(2, '0')}</span>
                      )}
                      {l.label}
                    </NavLink>
                  </motion.li>
                ))}
              </ul>
              <div className="space-y-4 border-t border-bone/10 px-5 py-5">
                <Link to="/register" onClick={() => setOpen(false)} className="btn-accent flex w-full justify-center">
                  Register Now
                </Link>
                <p className="label-mono text-center text-[0.55rem] text-mist/60">15 – 17 January 2027</p>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>,
        document.body,
      )}
    </header>
  )
}
