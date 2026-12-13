/**
 * Public configuration. Read first from /config.js (editable in the built
 * website, no rebuild needed), then from VITE_* build variables.
 * Everything here is PUBLIC — never put a service_role/secret key here.
 */
declare global {
  interface Window {
    EPSILON_CONFIG?: { supabaseUrl?: string; supabaseAnonKey?: string; turnstileSiteKey?: string }
  }
}
const rt = (typeof window !== 'undefined' && window.EPSILON_CONFIG) || {}
const pick = (a?: string, b?: string) => (a && a.trim() && !a.includes('YOUR-') ? a.trim() : b?.trim() || undefined)

/**
 * The Supabase URL must be just the project address, e.g.
 * https://abcd1234.supabase.co — anything after it (such as /rest/v1/ copied
 * from the API page) makes Supabase answer "Invalid path specified in request
 * URL". Keep only the address; a pasted dashboard link is turned into it too.
 */
export function normaliseSupabaseUrl(raw?: string): string | undefined {
  if (!raw) return undefined
  let v = raw.trim().replace(/^['"]|['"]$/g, '')
  if (!v) return undefined
  if (!/^https?:\/\//i.test(v)) v = 'https://' + v
  try {
    const u = new URL(v)
    const dash = /(^|\.)supabase\.com$/i.test(u.hostname) && u.pathname.match(/\/project\/([a-z0-9]{20})(\/|$)/i)
    if (dash) return `https://${dash[1].toLowerCase()}.supabase.co`
    return u.origin
  } catch {
    return v.replace(/\/+$/, '')
  }
}

export const SUPABASE_URL = normaliseSupabaseUrl(pick(rt.supabaseUrl, import.meta.env.VITE_SUPABASE_URL as string | undefined))
export const SUPABASE_ANON_KEY = pick(rt.supabaseAnonKey, import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)
export const TURNSTILE_SITE_KEY = pick(rt.turnstileSiteKey, import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined)
/** The CAPTCHA is optional: it is used only when a Turnstile site key is set. */
export const CAPTCHA_ENABLED = Boolean(TURNSTILE_SITE_KEY)
export const backendConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY && !SUPABASE_URL.includes('YOUR-PROJECT'))
