/**
 * Core logic of the `submit` Edge Function, kept free of Deno APIs so it can
 * be unit-tested with Node/Vitest. index.ts wires in the real dependencies.
 *
 * Flow: browser -> this function (verifies Cloudflare Turnstile) ->
 *       database function called with the SERVICE ROLE key, which only
 *       exists on the server. Team registration also needs a signed-in
 *       account: the user's access token is verified here and its user id is
 *       passed to submit_registration_v3, which checks the account again.
 */
export type FormKind = 'registration' | 'ambassador'

export interface TurnstileResult {
  success: boolean
  action?: string
  hostname?: string
  'error-codes'?: string[]
}

export interface Deps {
  verifyTurnstile(token: string, ip: string | null): Promise<TurnstileResult>
  callRpc(fn: string, args: Record<string, unknown>): Promise<{ data: unknown; error: { message: string } | null }>
  /** Returns the user id for a valid access token, or null. */
  verifyUser(accessToken: string): Promise<string | null>
  /** Exact origins allowed to call the endpoint, e.g. https://epsilon-2026.vercel.app */
  allowedOrigins: string[]
  /** Hostnames Turnstile tokens must have been issued for (optional extra check). */
  allowedHostnames?: string[]
}

const RPC: Record<FormKind, string> = {
  registration: 'submit_registration_v3',
  ambassador: 'submit_ambassador_v2',
}
const MAX_BODY = 32 * 1024
const IP_RE = /^[0-9A-Fa-f:.]{2,64}$/

/**
 * Client IP as seen by the platform. `cf-connecting-ip` is set by Cloudflare,
 * which sits in front of Supabase and overwrites any client-supplied value.
 * Otherwise we use the LAST X-Forwarded-For entry (appended by the nearest
 * trusted proxy), never the first one (which the client controls).
 */
export function clientIp(headers: Headers): string | null {
  const cf = headers.get('cf-connecting-ip')?.trim()
  if (cf && IP_RE.test(cf)) return cf
  const xff = headers.get('x-forwarded-for')
  if (xff) {
    const last = xff.split(',').map((s) => s.trim()).filter(Boolean).pop()
    if (last && IP_RE.test(last)) return last
  }
  return null
}

function corsHeaders(origin: string | null, allowed: string[]): Record<string, string> {
  const h: Record<string, string> = {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    Vary: 'Origin',
  }
  if (origin && allowed.includes(origin)) {
    h['Access-Control-Allow-Origin'] = origin
    h['Access-Control-Allow-Methods'] = 'POST, OPTIONS'
    h['Access-Control-Allow-Headers'] = 'content-type, apikey, authorization, x-client-info'
    h['Access-Control-Max-Age'] = '86400'
  }
  return h
}

const fail = (status: number, code: string, message: string, headers: Record<string, string>) =>
  new Response(JSON.stringify({ ok: false, code, message }), { status, headers })

export async function handle(req: Request, deps: Deps): Promise<Response> {
  const origin = req.headers.get('origin')
  const headers = corsHeaders(origin, deps.allowedOrigins)

  if (req.method === 'OPTIONS') {
    return new Response(null, { status: origin && deps.allowedOrigins.includes(origin) ? 204 : 403, headers })
  }
  if (req.method !== 'POST') return fail(405, 'METHOD', 'Use POST.', headers)
  // Browsers always send Origin on cross-site POSTs; reject unknown sites.
  if (origin && !deps.allowedOrigins.includes(origin)) return fail(403, 'ORIGIN', 'This site is not allowed to submit forms.', headers)
  if (!(req.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json'))
    return fail(415, 'INVALID', 'Send JSON.', headers)

  const text = await req.text()
  if (text.length > MAX_BODY) return fail(413, 'INVALID', 'The form is too large.', headers)

  let body: { form?: unknown; payload?: unknown; turnstileToken?: unknown }
  try {
    body = JSON.parse(text)
  } catch {
    return fail(400, 'INVALID', 'The form data was not understood.', headers)
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return fail(400, 'INVALID', 'The form data was not understood.', headers)
  const keys = Object.keys(body)
  if (keys.some((k) => !['form', 'payload', 'turnstileToken'].includes(k))) return fail(400, 'INVALID', 'Unexpected request field.', headers)

  const form = body.form
  if (form !== 'registration' && form !== 'ambassador') return fail(400, 'INVALID', 'Unknown form.', headers)
  if (!body.payload || typeof body.payload !== 'object' || Array.isArray(body.payload))
    return fail(400, 'INVALID', 'The form data was not understood.', headers)
  const token = body.turnstileToken
  if (typeof token !== 'string' || token.length < 10 || token.length > 2048)
    return fail(400, 'CAPTCHA', 'Please complete the security check.', headers)

  let userId: string | null = null
  if (form === 'registration') {
    const bearer = (req.headers.get('authorization') ?? '').match(/^Bearer\s+(\S{20,4096})$/i)?.[1]
    try {
      userId = bearer ? await deps.verifyUser(bearer) : null
    } catch {
      userId = null
    }
    if (!userId) return fail(401, 'AUTH_REQUIRED', 'Please sign in or create an account before registering your team.', headers)
  }

  const ip = clientIp(req.headers)
  let verdict: TurnstileResult
  try {
    verdict = await deps.verifyTurnstile(token, ip)
  } catch {
    return fail(503, 'CAPTCHA_UNAVAILABLE', 'The security check could not be verified. Please try again.', headers)
  }
  if (!verdict.success) return fail(403, 'CAPTCHA', 'The security check failed or expired. Please try again.', headers)
  if (verdict.action && verdict.action !== form) return fail(403, 'CAPTCHA', 'The security check does not match this form.', headers)
  if (deps.allowedHostnames?.length && verdict.hostname && !deps.allowedHostnames.includes(verdict.hostname))
    return fail(403, 'CAPTCHA', 'The security check was issued for another site.', headers)

  const args: Record<string, unknown> = { payload: body.payload, p_client_ip: ip }
  if (form === 'registration') args.p_user_id = userId
  const { data, error } = await deps.callRpc(RPC[form], args)
  if (error || !data || typeof data !== 'object') {
    return fail(502, 'SERVER', 'We could not save your form. Please try again.', headers)
  }
  return new Response(JSON.stringify(data), { status: 200, headers })
}

export async function verifyWithCloudflare(secret: string, token: string, ip: string | null, fetchImpl: typeof fetch = fetch): Promise<TurnstileResult> {
  const form = new URLSearchParams({ secret, response: token })
  if (ip) form.set('remoteip', ip)
  const res = await fetchImpl('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: form,
    signal: AbortSignal.timeout(8000),
  })
  if (!res.ok) throw new Error(`siteverify HTTP ${res.status}`)
  return (await res.json()) as TurnstileResult
}
