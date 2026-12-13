/*
 * EPSILON 2026 — WEBSITE SETTINGS
 * Edit the values below, save, and refresh the page.
 * These are PUBLIC values (they are visible to every visitor).
 * NEVER paste the Supabase "service_role" / "secret" key here.
 */
window.EPSILON_CONFIG = {
  // Supabase → Project Settings → API → Project URL
  supabaseUrl: 'https://YOUR-PROJECT-REF.supabase.co',
  // Supabase → Project Settings → API → "anon" / "publishable" key
  supabaseAnonKey: 'YOUR-PUBLIC-ANON-KEY',
  // OPTIONAL anti-spam CAPTCHA. Leave empty ('') for no security check.
  // (If you ever add one: Cloudflare → Turnstile → Site Key, and deploy the
  //  `submit` Edge Function — see supabase/functions/submit.)
  turnstileSiteKey: '',
}
