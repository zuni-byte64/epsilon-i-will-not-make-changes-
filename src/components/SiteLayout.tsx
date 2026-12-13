import { useCallback, useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Nav from './Nav'
import Loader from './Loader'
import SmoothScroll from './SmoothScroll'
import ChaosBackdrop from './ChaosBackdrop'
import Footer from './Footer'
import SoundLayer from './SoundLayer'
import { sceneBus } from '../three/bus'

// Pages that stay light (forms and legal text): no WebGL, static backdrop only.
const LIGHT = ['/register', '/privacy', '/rules']
const VIEW_OF: Record<string, number> = { '/': 0, '/about': 1, '/modules': 2, '/schedule': 3, '/ambassadors': 4, '/sponsors': 1, '/team': 4, '/faq': 3, '/contact': 5, '/previous-editions': 2 }

function StaticBackdrop() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10">
      <div className="bg-lattice absolute inset-0 opacity-60" />
      <div className="absolute -right-1/3 -top-1/4 h-[70vmax] w-[70vmax] rounded-full border border-dashed border-burgundy/40" />
      <div className="absolute -right-1/4 -top-1/6 h-[50vmax] w-[50vmax] rounded-full border border-burgundy/30" />
      <div className="absolute -left-1/4 bottom-0 h-[50vmax] w-[50vmax] rounded-full bg-burgundy/15 blur-[120px]" />
    </div>
  )
}

export default function SiteLayout() {
  const { pathname } = useLocation()
  const light = LIGHT.some((p) => pathname.startsWith(p))
  const [ready, setReady] = useState(light)
  const onReady = useCallback(() => setReady(true), [])

  useEffect(() => {
    sceneBus.view = pathname.startsWith('/modules/') ? 6 : (VIEW_OF[pathname] ?? 0)
    sceneBus.focus = -1
    const t = setTimeout(() => ScrollTrigger.refresh(), 120)
    return () => clearTimeout(t)
  }, [pathname])

  return (
    <>
      <Loader ready={ready} />
      <SmoothScroll />
      {light ? <StaticBackdrop /> : <ChaosBackdrop onReady={onReady} />}
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-lg focus:bg-crimson focus:px-4 focus:py-2 focus:text-bone">
        Skip to content
      </a>
      <Nav />
      <motion.main
        id="main"
        key={pathname}
        initial={{ opacity: 0, y: 18, filter: 'blur(8px)' }}
        animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
        transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
      >
        <Outlet />
      </motion.main>
      <Footer />
      <SoundLayer />
    </>
  )
}
