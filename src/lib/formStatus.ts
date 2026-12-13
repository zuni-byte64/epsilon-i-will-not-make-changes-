import { useEffect, useState } from 'react'
import { backendConfigured, SUPABASE_ANON_KEY, SUPABASE_URL } from './env'
import type { SubmitKind } from './submit'

export interface WindowStatus {
  open: boolean
  opens_at: string | null
  closes_at: string | null
}
export type StatusState =
  | { state: 'loading' }
  | { state: 'unknown' } // backend unreachable: show the form; the server still enforces the window
  | ({ state: 'ready' } & WindowStatus)

/** Reads the open/closed state from the database (form_status RPC). */
export async function fetchFormStatus(): Promise<Record<string, WindowStatus> | null> {
  if (!backendConfigured) return null
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/form_status`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', apikey: SUPABASE_ANON_KEY! },
      body: '{}',
      credentials: 'omit',
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) return null
    const data = await res.json()
    return data?.forms ?? null
  } catch {
    return null
  }
}

export function useFormStatus(kind: SubmitKind): StatusState {
  const [s, setS] = useState<StatusState>({ state: 'loading' })
  useEffect(() => {
    let alive = true
    fetchFormStatus().then((forms) => {
      if (!alive) return
      const w = forms?.[kind]
      setS(w ? { state: 'ready', ...w } : { state: 'unknown' })
    })
    return () => {
      alive = false
    }
  }, [kind])

  // Close the form in the browser the moment the deadline passes.
  useEffect(() => {
    if (s.state !== 'ready' || !s.open || !s.closes_at) return
    const ms = new Date(s.closes_at).getTime() - Date.now()
    if (ms > 2 ** 31 - 1) return
    const t = setTimeout(() => setS({ ...s, open: false }), Math.max(0, ms))
    return () => clearTimeout(t)
  }, [s])
  return s
}

export const formatDeadline = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'short' })
