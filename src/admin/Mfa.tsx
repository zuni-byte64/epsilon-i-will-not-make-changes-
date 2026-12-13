import { useEffect, useRef, useState, type FormEvent } from 'react'
import { getSupabase } from '../lib/supabase'
import BrandMark from '../components/BrandMark'

/**
 * Two-step verification with an authenticator app (TOTP), required for every
 * admin. The database refuses admin data to sessions that have not done this.
 */
export default function Mfa({ mode, factorId, email, onDone, onSignOut }: { mode: 'enroll' | 'verify'; factorId?: string; email: string; onDone: () => void; onSignOut: () => void }) {
  const [enroll, setEnroll] = useState<{ id: string; qr: string; secret: string } | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const started = useRef(false)

  useEffect(() => {
    if (mode !== 'enroll' || started.current) return
    started.current = true
    const supabase = getSupabase()
    ;(async () => {
      // Remove half-finished enrolments left by an abandoned attempt.
      const { data: list } = await supabase.auth.mfa.listFactors()
      for (const f of list?.all ?? []) if (f.status === 'unverified') await supabase.auth.mfa.unenroll({ factorId: f.id })
      const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Epsilon admin' })
      if (error) return setError(error.message)
      const qr = data.totp.qr_code.startsWith('data:') ? data.totp.qr_code : `data:image/svg+xml;utf8,${encodeURIComponent(data.totp.qr_code)}`
      setEnroll({ id: data.id, qr, secret: data.totp.secret })
    })()
  }, [mode])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const id = mode === 'enroll' ? enroll?.id : factorId
    if (!id || busy) return
    setBusy(true)
    setError('')
    const { error } = await getSupabase().auth.mfa.challengeAndVerify({ factorId: id, code: code.replace(/\s/g, '') })
    setBusy(false)
    if (error) {
      setError('That code was not accepted. Check your authenticator app and try again.')
      setCode('')
      return
    }
    onDone()
  }

  return (
    <main className="bg-lattice grid min-h-dvh place-items-center bg-void px-5 py-10">
      <form onSubmit={onSubmit} className="panel w-full max-w-md rounded-3xl p-8" aria-labelledby="mfa-title">
        <BrandMark className="text-2xl" />
        <h1 id="mfa-title" className="mt-6 font-display text-xl font-semibold">
          {mode === 'enroll' ? 'Set up two-step verification' : 'Two-step verification'}
        </h1>
        <p className="mt-1 text-sm text-mist/60">Signed in as {email}</p>
        {mode === 'enroll' ? (
          <div className="mt-5 space-y-4 text-sm text-mist/80">
            <p>Admins must use an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password, Authy…). Scan this code with the app, then enter the 6-digit code it shows.</p>
            {enroll ? (
              <>
                <img src={enroll.qr} alt="QR code for your authenticator app" className="mx-auto h-48 w-48 rounded-xl bg-white p-2" data-testid="mfa-qr" />
                <p className="text-xs text-mist/60">Can’t scan? Enter this key manually: <code className="break-all font-mono text-accent">{enroll.secret}</code></p>
              </>
            ) : (
              !error && <p className="label-mono text-mist/60">Preparing…</p>
            )}
          </div>
        ) : (
          <p className="mt-5 text-sm text-mist/80">Enter the 6-digit code from your authenticator app.</p>
        )}
        <label htmlFor="mfa-code" className="mt-6 mb-2 block text-sm font-semibold">6-digit code</label>
        <input
          id="mfa-code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9 ]{6,7}"
          maxLength={7}
          required
          className="field-input text-center font-mono text-2xl tracking-[0.4em]"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/[^0-9 ]/g, ''))}
        />
        {error && <p role="alert" className="mt-4 text-sm text-[#f2a65a]">{error}</p>}
        <button type="submit" disabled={busy || code.replace(/\s/g, '').length !== 6} className="btn-accent mt-6 w-full justify-center disabled:opacity-60">
          {busy ? 'Verifying…' : 'Verify'}
        </button>
        <button type="button" onClick={onSignOut} className="mt-4 w-full text-center text-xs text-mist/60 hover:text-accent">Sign out</button>
      </form>
    </main>
  )
}
