import { useEffect, useState } from 'react'
import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js'
import { backendConfigured, SUPABASE_ANON_KEY, SUPABASE_URL } from './env'

/**
 * Participant accounts (Supabase Auth: email + password, or Google).
 * Separate from the admin client (src/lib/supabase.ts): its own storage key,
 * and the PKCE flow, so a Google / email-confirmation redirect comes back as
 * `?code=…`, which also works with the standalone #/ addresses.
 * Passwords never touch our code beyond being sent to Supabase Auth over
 * HTTPS; Supabase stores only a bcrypt hash.
 */
let client: SupabaseClient | null = null

export const authAvailable = backendConfigured

export function getAuthClient(): SupabaseClient {
  if (!backendConfigured) throw new Error('Sign-in is not set up yet: paste your Supabase URL and anon key into config.js.')
  client ??= createClient(SUPABASE_URL!, SUPABASE_ANON_KEY!, {
    auth: {
      flowType: 'pkce',
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: 'epsilon-account',
    },
  })
  return client
}

const STANDALONE = import.meta.env.VITE_STANDALONE === '1'

/** Where Supabase sends people back after Google sign-in or email confirmation. */
export function authRedirectUrl(): string {
  const { origin, pathname } = window.location
  return STANDALONE ? `${origin}${pathname}` : `${origin}/login`
}

/** Opened from the file system (double-click): browsers block sign-in redirects there. */
export const fileProtocol = typeof window !== 'undefined' && window.location.protocol === 'file:'

const NEXT_KEY = 'epsilon-after-login'
export function rememberNext(path: string) {
  sessionStorage.setItem(NEXT_KEY, safeNext(path))
}
export function takeNext(fallback = '/register'): string {
  const v = sessionStorage.getItem(NEXT_KEY)
  sessionStorage.removeItem(NEXT_KEY)
  return v ? safeNext(v) : fallback
}
/** Only same-site paths like /register?module=x — never another website. */
export function safeNext(path: string | null | undefined): string {
  return path && /^\/(?!\/)[\w\-/?=&%.]*$/.test(path) ? path : '/register'
}

export function displayName(session: Session | null): string {
  const meta = session?.user.user_metadata as { full_name?: string; name?: string } | undefined
  return meta?.full_name || meta?.name || session?.user.email || ''
}

export type SessionState = { loading: boolean; session: Session | null }

export function useSession(): SessionState {
  const [state, setState] = useState<SessionState>({ loading: authAvailable, session: null })
  useEffect(() => {
    if (!authAvailable) return
    const c = getAuthClient()
    let alive = true
    c.auth.getSession().then(({ data }) => alive && setState({ loading: false, session: data.session }))
    const { data: sub } = c.auth.onAuthStateChange((_event, session) => {
      if (alive) setState({ loading: false, session })
    })
    return () => {
      alive = false
      sub.subscription.unsubscribe()
    }
  }, [])
  return state
}

/** A fresh access token for the signed-in account, or null. */
export async function getAccessToken(): Promise<string | null> {
  if (!authAvailable) return null
  const { data } = await getAuthClient().auth.getSession()
  return data.session?.access_token ?? null
}

/** Friendly wording for Supabase Auth errors. */
export function authErrorMessage(e: { message?: string; code?: string; status?: number } | null | undefined): string {
  const m = (e?.message ?? '').toLowerCase()
  const code = e?.code ?? ''
  if (code === 'invalid_credentials' || m.includes('invalid login credentials')) return 'The email address or password is incorrect.'
  if (code === 'email_not_confirmed' || m.includes('email not confirmed'))
    return 'Please confirm your email address first: open the link we emailed you, then sign in.'
  if (code === 'user_already_exists' || m.includes('already registered')) return 'An account with this email address already exists. Please sign in instead.'
  if (code === 'weak_password' || m.includes('password should')) return e?.message ?? 'Please choose a stronger password.'
  if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit' || e?.status === 429)
    return 'Too many attempts. Please wait a few minutes and try again.'
  if (code === 'signup_disabled' || m.includes('signups not allowed')) return 'New sign-ups are currently turned off.'
  if (m.includes('provider is not enabled') || m.includes('unsupported provider'))
    return 'Google sign-in is not switched on yet. Please use email and password.'
  if (m.includes('failed to fetch') || m.includes('network')) return 'We could not reach the server. Check your connection and try again.'
  return e?.message || 'Something went wrong. Please try again.'
}
