// Supabase Edge Function: POST /functions/v1/submit
// Secrets (set with `supabase secrets set`, never in the frontend):
//   TURNSTILE_SECRET_KEY  – Cloudflare Turnstile secret key
//   ALLOWED_ORIGINS       – comma-separated, e.g. https://epsilon-2026.vercel.app,http://localhost:5173
//   ALLOWED_HOSTNAMES     – optional, comma-separated hostnames for Turnstile tokens
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase automatically.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { handle, verifyWithCloudflare } from './handler.ts'

const url = Deno.env.get('SUPABASE_URL')
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
const turnstileSecret = Deno.env.get('TURNSTILE_SECRET_KEY')
const list = (v: string | undefined) => (v ?? '').split(',').map((s) => s.trim()).filter(Boolean)

if (!url || !serviceKey || !turnstileSecret) {
  console.error('submit: missing SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY or TURNSTILE_SECRET_KEY')
}

const db = createClient(url ?? '', serviceKey ?? '', { auth: { persistSession: false, autoRefreshToken: false } })

Deno.serve((req) =>
  handle(req, {
    allowedOrigins: list(Deno.env.get('ALLOWED_ORIGINS')),
    allowedHostnames: list(Deno.env.get('ALLOWED_HOSTNAMES')),
    verifyTurnstile: (token, ip) => verifyWithCloudflare(turnstileSecret ?? '', token, ip),
    verifyUser: async (accessToken) => {
      const { data, error } = await db.auth.getUser(accessToken)
      return error || !data.user || data.user.is_anonymous ? null : data.user.id
    },
    callRpc: async (fn, args) => {
      const { data, error } = await db.rpc(fn, args)
      return { data, error: error ? { message: error.message } : null }
    },
  }),
)
