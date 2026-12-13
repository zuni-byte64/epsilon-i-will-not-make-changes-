import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { backendConfigured, SUPABASE_ANON_KEY, SUPABASE_URL } from './env'

/** Used by the /admin area only. Public pages never load supabase-js. */
export const supabaseConfigured = backendConfigured

// Guard: refuse to run if someone pasted a secret/service_role key by mistake.
function looksLikeSecretKey(key: string): boolean {
  if (key.startsWith('sb_secret_')) return true
  try {
    const payload = JSON.parse(atob((key.split('.')[1] ?? '').replace(/-/g, '+').replace(/_/g, '/')))
    return payload?.role === 'service_role'
  } catch {
    return false
  }
}

let client: SupabaseClient | null = null

export function getSupabase(): SupabaseClient {
  if (!supabaseConfigured) {
    throw new Error('Supabase is not configured. Paste your Supabase URL and anon key into config.js.')
  }
  if (looksLikeSecretKey(SUPABASE_ANON_KEY!)) {
    throw new Error('A secret/service_role key was supplied to the browser. Use the public anon/publishable key only.')
  }
  client ??= createClient(SUPABASE_URL!, SUPABASE_ANON_KEY!, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      storageKey: 'epsilon-admin-auth',
      // sessionStorage: the admin session (which contains the admin's email)
      // is forgotten when the tab closes instead of persisting on the device.
      storage: typeof window !== 'undefined' ? window.sessionStorage : undefined,
    },
  })
  return client
}
