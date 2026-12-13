import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { TURNSTILE_SITE_KEY } from '../lib/env'

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: Record<string, unknown>) => string
      reset: (id?: string) => void
      remove: (id?: string) => void
    }
    __epsTurnstileLoading?: Promise<void>
  }
}

const SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

function loadScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve()
  window.__epsTurnstileLoading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = SRC
    s.async = true
    s.onload = () => resolve()
    s.onerror = () => {
      window.__epsTurnstileLoading = undefined
      reject(new Error('Turnstile failed to load'))
    }
    document.head.appendChild(s)
  })
  return window.__epsTurnstileLoading
}

export interface TurnstileHandle {
  reset(): void
}

/** Cloudflare Turnstile widget. The token it produces is verified on the server. */
const Turnstile = forwardRef<TurnstileHandle, { action: string; onToken: (t: string) => void }>(function Turnstile({ action, onToken }, ref) {
  const box = useRef<HTMLDivElement>(null)
  const id = useRef<string | undefined>(undefined)
  const [error, setError] = useState('')
  const cb = useRef(onToken)
  cb.current = onToken

  useImperativeHandle(ref, () => ({
    reset() {
      cb.current('')
      if (id.current !== undefined) window.turnstile?.reset(id.current)
    },
  }))

  useEffect(() => {
    if (!TURNSTILE_SITE_KEY) {
      setError('Security check is not set up yet: paste your Cloudflare Turnstile site key into config.js (turnstileSiteKey).')
      return
    }
    if (location.protocol === 'file:') {
      setError('The security check cannot run when index.html is opened by double-click. Open it with Live Server or from your real web address.')
      return
    }
    let cancelled = false
    loadScript()
      .then(() => {
        if (cancelled || !box.current || !window.turnstile) return
        id.current = window.turnstile.render(box.current, {
          sitekey: TURNSTILE_SITE_KEY,
          action,
          theme: 'dark',
          appearance: 'always',
          callback: (t: string) => {
            setError('')
            cb.current(t)
          },
          'expired-callback': () => cb.current(''),
          'error-callback': () => {
            cb.current('')
            setError('The security check could not load. Check your connection or disable content blockers, then reload.')
          },
        })
      })
      .catch(() => setError('The security check could not load. Check your connection or disable content blockers, then reload.'))
    return () => {
      cancelled = true
      if (id.current !== undefined) window.turnstile?.remove(id.current)
      id.current = undefined
    }
  }, [action])

  return (
    <div>
      <div ref={box} className="min-h-[65px]" data-testid="turnstile" />
      {error && <p role="alert" className="mt-2 text-sm text-[#f2a65a]">{error}</p>}
    </div>
  )
})
export default Turnstile
