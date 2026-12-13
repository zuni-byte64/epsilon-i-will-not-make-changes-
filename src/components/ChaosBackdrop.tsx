import { lazy, Suspense, useEffect, useState } from 'react'
import ErrorBoundary from './ErrorBoundary'
import { hasWebGL, usePrefersReducedMotion } from '../lib/motion'

// three.js is ~600 KB — it is fetched only after the page is interactive.
const Scene = lazy(() => import('../three/Scene'))

/** Static CSS backdrop always renders; the 3D scene layers on top if possible. */
export default function ChaosBackdrop({ onReady }: { onReady?: () => void }) {
  const reduced = usePrefersReducedMotion()
  const [load, setLoad] = useState(false)
  // Skip 3D on devices that ask to save data or have very little memory.
  const [supported] = useState(() => {
    const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } }
    if (nav.connection?.saveData) return false
    if (nav.deviceMemory !== undefined && nav.deviceMemory <= 2) return false
    return hasWebGL()
  })

  useEffect(() => {
    if (!supported) {
      onReady?.()
      return
    }
    const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback
    if (ric) ric(() => setLoad(true), { timeout: 600 })
    else setTimeout(() => setLoad(true), 200)
  }, [supported, onReady])

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="bg-lattice absolute inset-0 opacity-70" />
      <div className="absolute -left-1/4 top-1/3 h-[60vmax] w-[60vmax] rounded-full bg-burgundy/20 blur-[120px]" />
      <div className="absolute -right-1/4 -top-1/4 h-[50vmax] w-[50vmax] rounded-full bg-ember/10 blur-[140px]" />
      {load && (
        <ErrorBoundary fallback={null}>
          <Suspense fallback={null}>
            <div className="absolute inset-0 animate-[fadein_1.6s_ease_forwards] opacity-0">
              <Scene reduced={reduced} onReady={onReady} />
            </div>
          </Suspense>
        </ErrorBoundary>
      )}
      <div className="grain absolute inset-0" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_40%,rgba(11,11,14,0.85)_100%)]" />
      <style>{`@keyframes fadein{to{opacity:1}}`}</style>
    </div>
  )
}
