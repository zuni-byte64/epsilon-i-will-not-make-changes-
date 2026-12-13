import { useCallback, useEffect, useRef, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { getSupabase, supabaseConfigured } from '../lib/supabase'
import Login from './Login'
import Mfa from './Mfa'
import Dashboard from './Dashboard'

type Gate =
  | { kind: 'loading' }
  | { kind: 'signed-out' }
  | { kind: 'not-admin'; email: string }
  | { kind: 'mfa-enroll'; email: string }
  | { kind: 'mfa-verify'; email: string; factorId: string }
  | { kind: 'admin'; email: string; userId: string }
  | { kind: 'error'; message: string }

/**
 * UI gate for /admin. This decides which SCREEN to show; the real protection
 * is in the database: rows are returned only to listed admins whose session
 * passed MFA (aal2), whatever this component does.
 *
 * Stale-state protection: every check gets a sequence number and the user id
 * it was started for. A slower, older check can never overwrite the result of
 * a newer one, and the dashboard is re-mounted (state wiped) when the user changes.
 */
export default function AdminApp() {
  const [gate, setGate] = useState<Gate>({ kind: 'loading' })
  const seq = useRef(0)

  useEffect(() => {
    document.title = 'Admin — Epsilon VII'
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex, nofollow'
    document.head.appendChild(meta)
    return () => meta.remove()
  }, [])

  const check = useCallback(async (session: Session | null) => {
    const my = ++seq.current
    const stale = () => my !== seq.current
    setGate({ kind: 'loading' })
    if (!session) return setGate({ kind: 'signed-out' })
    const supabase = getSupabase()
    const email = session.user.email ?? ''
    try {
      const { data: status, error } = await supabase.rpc('admin_account_status')
      if (stale()) return
      if (error) throw error
      if (!status?.is_admin) return setGate({ kind: 'not-admin', email })

      const { data: aal, error: aalErr } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
      if (stale()) return
      if (aalErr) throw aalErr
      if (aal.currentLevel === 'aal2') return setGate({ kind: 'admin', email, userId: session.user.id })

      const { data: factors, error: fErr } = await supabase.auth.mfa.listFactors()
      if (stale()) return
      if (fErr) throw fErr
      const verified = factors.totp.find((f) => f.status === 'verified')
      setGate(verified ? { kind: 'mfa-verify', email, factorId: verified.id } : { kind: 'mfa-enroll', email })
    } catch (e) {
      if (!stale()) setGate({ kind: 'error', message: (e as Error).message })
    }
  }, [])

  useEffect(() => {
    if (!supabaseConfigured) {
      setGate({ kind: 'error', message: 'Supabase is not configured. Paste your Supabase URL and anon key into config.js.' })
      return
    }
    let supabase
    try {
      supabase = getSupabase()
    } catch (e) {
      setGate({ kind: 'error', message: (e as Error).message })
      return
    }
    let lastUser: string | null | undefined
    supabase.auth.getSession().then(({ data }) => {
      lastUser = data.session?.user.id ?? null
      check(data.session)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      const uid = s?.user.id ?? null
      const userChanged = uid !== lastUser
      lastUser = uid
      // Re-check whenever identity or assurance level may have changed.
      if (userChanged || ['SIGNED_IN', 'SIGNED_OUT', 'MFA_CHALLENGE_VERIFIED', 'USER_UPDATED'].includes(event)) {
        setTimeout(() => check(s), 0) // never call Supabase inside the auth callback
      }
    })
    // Another tab signing out / in changes sessionStorage only for this tab, but
    // re-check when the tab regains focus in case the session expired meanwhile.
    const onFocus = () => supabase.auth.getSession().then(({ data }) => {
      if ((data.session?.user.id ?? null) !== lastUser) {
        lastUser = data.session?.user.id ?? null
        check(data.session)
      }
    })
    window.addEventListener('focus', onFocus)
    return () => {
      sub.subscription.unsubscribe()
      window.removeEventListener('focus', onFocus)
      seq.current++ // invalidate in-flight checks
    }
  }, [check])

  const signOut = async () => {
    seq.current++
    setGate({ kind: 'signed-out' })
    await getSupabase().auth.signOut()
  }
  const recheck = () => getSupabase().auth.getSession().then(({ data }) => check(data.session))

  switch (gate.kind) {
    case 'loading':
      return <div className="grid min-h-dvh place-items-center bg-void"><p className="label-mono text-mist/60">Verifying access…</p></div>
    case 'error':
      return (
        <div className="grid min-h-dvh place-items-center bg-void px-6 text-center">
          <div>
            <p role="alert" className="max-w-md text-[#f5c08a]">{gate.message}</p>
            <button className="btn-ghost mt-6" onClick={signOut}>Sign out</button>
          </div>
        </div>
      )
    case 'signed-out':
      return <Login />
    case 'not-admin':
      return (
        <div className="grid min-h-dvh place-items-center bg-void px-6 text-center">
          <div>
            <h1 className="font-display text-2xl font-semibold">Access denied</h1>
            <p className="mt-3 text-mist/70">This account ({gate.email}) is not an Epsilon administrator.</p>
            <button className="btn-ghost mt-6" onClick={signOut}>Sign out</button>
          </div>
        </div>
      )
    case 'mfa-enroll':
    case 'mfa-verify':
      return <Mfa mode={gate.kind === 'mfa-enroll' ? 'enroll' : 'verify'} factorId={gate.kind === 'mfa-verify' ? gate.factorId : undefined} email={gate.email} onDone={recheck} onSignOut={signOut} />
    case 'admin':
      return <Dashboard key={gate.userId} email={gate.email} onSignOut={signOut} onAccessLost={recheck} />
  }
}
