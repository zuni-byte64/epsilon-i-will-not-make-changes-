import { useState, type FormEvent } from 'react'
import { getSupabase } from '../lib/supabase'
import BrandMark from '../components/BrandMark'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    const { error } = await getSupabase().auth.signInWithPassword({ email: email.trim(), password })
    setBusy(false)
    // Deliberately vague: don't reveal whether the email exists.
    if (error) setError(error.status === 429 ? 'Too many attempts. Please wait a few minutes.' : 'Invalid email or password.')
  }

  return (
    <main className="bg-lattice grid min-h-dvh place-items-center bg-void px-5">
      <form onSubmit={onSubmit} className="panel w-full max-w-sm rounded-3xl p-8" aria-labelledby="login-title">
        <BrandMark className="text-2xl" />
        <h1 id="login-title" className="mt-6 font-display text-xl font-semibold">Administrator sign in</h1>
        <p className="mt-1 text-sm text-mist/60">Authorised Epsilon staff only.</p>
        <label htmlFor="admin-email" className="mt-6 mb-2 block text-sm font-semibold">Email</label>
        <input id="admin-email" type="email" autoComplete="username" required className="field-input" value={email} onChange={(e) => setEmail(e.target.value)} />
        <label htmlFor="admin-password" className="mt-4 mb-2 block text-sm font-semibold">Password</label>
        <input id="admin-password" type="password" autoComplete="current-password" required className="field-input" value={password} onChange={(e) => setPassword(e.target.value)} />
        {error && <p role="alert" className="mt-4 text-sm text-[#f2a65a]">{error}</p>}
        <button type="submit" disabled={busy} className="btn-accent mt-6 w-full justify-center disabled:opacity-60">
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </main>
  )
}
