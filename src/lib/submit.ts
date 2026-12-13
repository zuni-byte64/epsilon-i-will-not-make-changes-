import type { FieldDef } from '../config/forms'
import { buildPayload, type FormValues } from './validation'
import { backendConfigured, CAPTCHA_ENABLED, SUPABASE_ANON_KEY, SUPABASE_URL } from './env'

export type SubmitKind = 'registration' | 'ambassador'

export type SubmitResult =
  | { ok: true; id: string; duplicateRetry?: boolean }
  | { ok: false; code: string; message: string; field?: string }

const TIMEOUT_MS = 20000

/**
 * Without a CAPTCHA (no Turnstile site key in config.js) the form goes
 * straight to the database function submit_*_public, which validates it,
 * rate-limits and checks the deadline (migration 005).
 * With a CAPTCHA it goes to the `submit` Edge Function, which verifies the
 * CAPTCHA and then saves it through a function the public cannot call.
 * The same clientToken is reused for retries of unchanged data, so a retry
 * after a timeout can never create a second registration.
 */
export async function submitForm(
  kind: SubmitKind,
  fields: FieldDef[],
  values: FormValues,
  meta: { clientToken: string; startedAt: number; honeypot: string; turnstileToken: string },
): Promise<SubmitResult> {
  if (!backendConfigured) {
    return { ok: false, code: 'NOT_CONFIGURED', message: 'The registration server is not set up yet: paste your Supabase URL and anon key into config.js.' }
  }
  const payload = {
    ...buildPayload(fields, values),
    client_token: meta.clientToken,
    elapsed_ms: Math.round(performance.now() - meta.startedAt),
    website: meta.honeypot,
  }
  // Team registration needs a signed-in account; its token proves who is submitting.
  let bearer = SUPABASE_ANON_KEY!
  if (kind === 'registration') {
    const { getAccessToken } = await import('./auth')
    const token = await getAccessToken().catch(() => null)
    if (!token) return { ok: false, code: 'AUTH_REQUIRED', message: 'Your sign-in has expired. Please sign in again, then press Register Now.' }
    bearer = token
  }
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS)
  try {
    const res = CAPTCHA_ENABLED
      ? await fetch(`${SUPABASE_URL}/functions/v1/submit`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', apikey: SUPABASE_ANON_KEY!, Authorization: `Bearer ${bearer}` },
          body: JSON.stringify({ form: kind, payload, turnstileToken: meta.turnstileToken }),
          signal: ctrl.signal,
          credentials: 'omit',
        })
      : await fetch(`${SUPABASE_URL}/rest/v1/rpc/${kind === 'registration' ? 'submit_registration_public' : 'submit_ambassador_public'}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', apikey: SUPABASE_ANON_KEY!, Authorization: `Bearer ${bearer}` },
          body: JSON.stringify({ payload }),
          signal: ctrl.signal,
          credentials: 'omit',
        })
    let data: { ok?: boolean; id?: string; code?: string; message?: string; field?: string; retry?: boolean } | null = null
    try {
      data = await res.json()
    } catch {
      data = null
    }
    if (data?.ok && data.id) return { ok: true, id: data.id, duplicateRetry: data.retry }
    if (data && data.ok === false) {
      return { ok: false, code: data.code ?? 'UNKNOWN', message: data.message ?? 'Something went wrong. Please try again.', field: data.field }
    }
    if (res.status === 401 || res.status === 403) {
      return { ok: false, code: 'AUTH_REQUIRED', message: 'Please sign in again before submitting — your sign-in may have expired.' }
    }
    return { ok: false, code: 'SERVER', message: `The server could not process the form (HTTP ${res.status}). Please try again.` }
  } catch (e) {
    if ((e as Error).name === 'AbortError') {
      return {
        ok: false,
        code: 'TIMEOUT',
        message: 'The server took too long to answer. Your details are still here — press submit again. You will not be registered twice.',
      }
    }
    return { ok: false, code: 'NETWORK', message: 'We could not reach the server. Check your connection and press submit again — you will not be registered twice.' }
  } finally {
    clearTimeout(timer)
  }
}
