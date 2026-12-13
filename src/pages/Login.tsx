import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  authAvailable,
  authErrorMessage,
  authRedirectUrl,
  fileProtocol,
  getAuthClient,
  rememberNext,
  safeNext,
  takeNext,
} from '../lib/auth'
import { usePageTitle } from '../lib/usePageTitle'

type Mode = 'signin' | 'signup'
type Notice = { kind: 'error' | 'info'; text: string } | null

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

function GoogleIcon() {
  return (
    <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z" />
    </svg>
  )
}

export default function Login() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [mode, setMode] = useState<Mode>(params.get('mode') === 'signup' ? 'signup' : 'signin')
  usePageTitle(mode === 'signup' ? 'Create account' : 'Sign in')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [checking, setChecking] = useState(authAvailable)
  const [notice, setNotice] = useState<Notice>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [resendable, setResendable] = useState(false)
  const next = useRef(safeNext(params.get('next')))
  const left = useRef(false)

  // Already signed in, or coming back from Google / an email-confirmation link.
  useEffect(() => {
    if (!authAvailable) return
    if (params.get('next')) rememberNext(next.current)
    const url = new URL(window.location.href)
    const returning = url.searchParams.has('code') || url.searchParams.has('error_description')
    const failed = url.searchParams.get('error_description')
    const c = getAuthClient()
    let alive = true
    c.auth.getSession().then(({ data, error }) => {
      if (!alive) return
      if (returning) {
        // Remove ?code=… from the address bar (read it now: we may already have moved on).
        const cur = new URL(window.location.href)
        for (const k of ['code', 'error', 'error_code', 'error_description']) cur.searchParams.delete(k)
        window.history.replaceState(window.history.state, '', cur.pathname + cur.search + cur.hash)
      }
      if (data.session) {
        if (!left.current) {
          left.current = true
          navigate(takeNext(next.current), { replace: true })
        }
        return
      }
      setChecking(false)
      if (failed) setNotice({ kind: 'error', text: failed.replace(/\+/g, ' ') })
      else if (returning || error)
        setNotice({ kind: 'info', text: 'We could not finish signing you in on this device. If you have just confirmed your email address, please sign in below.' })
    })
    const { data: sub } = c.auth.onAuthStateChange((event, session) => {
      if (alive && session && !left.current && (event === 'SIGNED_IN' || event === 'INITIAL_SESSION')) {
        left.current = true
        navigate(takeNext(next.current), { replace: true })
      }
    })
    return () => {
      alive = false
      sub.subscription.unsubscribe()
    }
  }, [navigate, params])

  const switchMode = (m: Mode) => {
    setMode(m)
    setNotice(null)
    setErrors({})
    setResendable(false)
  }

  function validate(): Record<string, string> {
    const e: Record<string, string> = {}
    if (mode === 'signup') {
      const n = name.trim()
      if (n.length < 2) e.name = 'Please enter your full name.'
      else if (n.length > 120) e.name = 'Your name is too long (120 characters at most).'
    }
    if (!EMAIL_RE.test(email.trim())) e.email = 'Please enter a valid email address.'
    if (mode === 'signup') {
      if (password.length < 8) e.password = 'Use at least 8 characters.'
      else if (password.length > 72) e.password = 'Use 72 characters at most.'
      else if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) e.password = 'Use at least one letter and one number.'
    } else if (!password) e.password = 'Please enter your password.'
    return e
  }

  async function onSubmit(ev: FormEvent) {
    ev.preventDefault()
    if (busy) return
    const e = validate()
    setErrors(e)
    setNotice(null)
    setResendable(false)
    if (Object.keys(e).length) return
    setBusy(true)
    rememberNext(next.current)
    const c = getAuthClient()
    try {
      if (mode === 'signup') {
        const { data, error } = await c.auth.signUp({
          email: email.trim().toLowerCase(),
          password,
          options: { data: { full_name: name.trim() }, emailRedirectTo: authRedirectUrl() },
        })
        if (error) throw error
        if (data.session) return // onAuthStateChange redirects
        if (data.user && (data.user.identities ?? []).length === 0) {
          setNotice({ kind: 'error', text: 'An account with this email address already exists. Please sign in instead.' })
        } else {
          setNotice({ kind: 'info', text: `Almost done: we sent a confirmation link to ${email.trim()}. Open it, then sign in to register your team.` })
          setPassword('')
          setResendable(true)
        }
      } else {
        const { error } = await c.auth.signInWithPassword({ email: email.trim().toLowerCase(), password })
        if (error) {
          if (error.code === 'email_not_confirmed' || /not confirmed/i.test(error.message)) setResendable(true)
          throw error
        }
      }
    } catch (err) {
      setNotice({ kind: 'error', text: authErrorMessage(err as { message?: string; code?: string; status?: number }) })
    } finally {
      setBusy(false)
    }
  }

  async function google() {
    if (busy) return
    setBusy(true)
    setNotice(null)
    rememberNext(next.current)
    const { error } = await getAuthClient().auth.signInWithOAuth({ provider: 'google', options: { redirectTo: authRedirectUrl() } })
    if (error) {
      setNotice({ kind: 'error', text: authErrorMessage(error) })
      setBusy(false)
    }
  }

  async function resend() {
    setBusy(true)
    const { error } = await getAuthClient().auth.resend({ type: 'signup', email: email.trim().toLowerCase(), options: { emailRedirectTo: authRedirectUrl() } })
    setBusy(false)
    setNotice(error ? { kind: 'error', text: authErrorMessage(error) } : { kind: 'info', text: 'We sent the confirmation link again. Check your inbox (and spam folder).' })
  }

  const field = (id: string, label: string, input: React.ReactNode) => (
    <div>
      <label htmlFor={id} className="mb-2 block text-sm font-semibold">{label}</label>
      {input}
      {errors[id] && <p id={`${id}-err`} className="mt-1.5 text-xs text-[#f5c08a]">{errors[id]}</p>}
    </div>
  )

  return (
    <div className="mx-auto grid min-h-[80dvh] max-w-md content-center px-5 pb-24 pt-28 md:pt-36">
      <h1 className="font-display text-[clamp(2rem,6vw,3rem)] font-semibold leading-[1.05] tracking-tight">
        {mode === 'signup' ? <>Create your <span className="text-accent">account</span></> : <>Sign <span className="text-accent">in</span></>}
      </h1>
      <p className="mt-3 text-mist/80">An account is needed to register a team for Epsilon VII.</p>

      <div className="panel mt-8 rounded-3xl p-6 sm:p-8" data-testid="auth-panel">
        <div role="tablist" aria-label="Account" className="grid grid-cols-2 gap-1 rounded-full border border-bone/10 bg-void/40 p-1">
          {(['signin', 'signup'] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => switchMode(m)}
              className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors ${mode === m ? 'bg-crimson text-bone' : 'text-mist/70 hover:text-bone'}`}
            >
              {m === 'signin' ? 'Sign in' : 'Create account'}
            </button>
          ))}
        </div>

        {!authAvailable ? (
          <p role="alert" className="mt-6 text-sm text-[#f5c08a]">Sign-in is not set up yet: paste your Supabase URL and anon key into config.js.</p>
        ) : checking ? (
          <p className="label-mono mt-8 text-mist/60">Checking your session…</p>
        ) : (
          <>
            {fileProtocol && (
              <p className="mt-6 rounded-xl border border-[#e8833a]/40 bg-[#e8833a]/10 px-4 py-3 text-sm text-[#f5c08a]">
                Sign-in needs the website to be opened through a web address (for example with Live Server or online), not by double-clicking the file.
              </p>
            )}
            <button type="button" onClick={google} disabled={busy} className="btn-ghost mt-6 w-full justify-center gap-3 disabled:opacity-60" data-testid="google-signin">
              <GoogleIcon />
              {mode === 'signup' ? 'Sign up with Google' : 'Continue with Google'}
            </button>
            <div className="my-6 flex items-center gap-3 text-xs text-mist/50" aria-hidden>
              <span className="h-px flex-1 bg-bone/10" />or<span className="h-px flex-1 bg-bone/10" />
            </div>
            <form onSubmit={onSubmit} noValidate className="space-y-5">
              {mode === 'signup' &&
                field('name', 'Full name', (
                  <input id="name" name="name" className="field-input" autoComplete="name" value={name} maxLength={120}
                    onChange={(e) => setName(e.target.value)} aria-invalid={!!errors.name} aria-describedby={errors.name ? 'name-err' : undefined} />
                ))}
              {field('email', 'Email address', (
                <input id="email" name="email" type="email" inputMode="email" className="field-input" autoComplete="email" value={email} maxLength={254}
                  onChange={(e) => setEmail(e.target.value)} aria-invalid={!!errors.email} aria-describedby={errors.email ? 'email-err' : undefined} />
              ))}
              {field('password', 'Password', (
                <div className="relative">
                  <input id="password" name="password" type={show ? 'text' : 'password'} className="field-input pr-20" value={password} maxLength={72}
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    onChange={(e) => setPassword(e.target.value)} aria-invalid={!!errors.password}
                    aria-describedby={errors.password ? 'password-err' : mode === 'signup' ? 'password-help' : undefined} />
                  <button type="button" onClick={() => setShow((s) => !s)} className="label-mono absolute right-3 top-1/2 -translate-y-1/2 text-[0.55rem] text-mist/60 hover:text-bone"
                    aria-label={show ? 'Hide password' : 'Show password'}>
                    {show ? 'Hide' : 'Show'}
                  </button>
                </div>
              ))}
              {mode === 'signup' && !errors.password && <p id="password-help" className="-mt-3 text-xs text-mist/55">At least 8 characters, with a letter and a number.</p>}

              {notice && (
                <p role={notice.kind === 'error' ? 'alert' : 'status'} data-testid="auth-notice"
                  className={`rounded-xl border px-4 py-3 text-sm ${notice.kind === 'error' ? 'border-[#e8833a]/40 bg-[#e8833a]/10 text-[#f5c08a]' : 'border-accent/30 bg-accent/[0.07] text-bone/90'}`}>
                  {notice.text}
                </p>
              )}
              {resendable && (
                <button type="button" onClick={resend} disabled={busy} className="text-sm text-accent underline underline-offset-2 disabled:opacity-60">
                  Send the confirmation email again
                </button>
              )}
              <button type="submit" disabled={busy} className="btn-accent w-full justify-center disabled:opacity-60">
                {busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : 'Sign in'}
              </button>
            </form>
            <p className="mt-6 text-center text-sm text-mist/70">
              {mode === 'signup' ? 'Already have an account? ' : 'New here? '}
              <button type="button" className="text-accent underline underline-offset-2" onClick={() => switchMode(mode === 'signup' ? 'signin' : 'signup')}>
                {mode === 'signup' ? 'Sign in' : 'Create an account'}
              </button>
            </p>
          </>
        )}
      </div>
    </div>
  )
}
