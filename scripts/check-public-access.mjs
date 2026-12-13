#!/usr/bin/env node
/**
 * Checks what an anonymous visitor can reach on your LIVE Supabase project,
 * using only the public URL and anon key (the same ones the website uses).
 *
 *   SUPABASE_URL=https://xxxx.supabase.co SUPABASE_ANON_KEY=... node scripts/check-public-access.mjs
 *   (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are accepted too)
 *
 * It only reports PASS when the server gave a *specific* expected answer.
 * A wrong key, a missing table or function, a 5xx error, a timeout or a
 * network failure is always reported as FAIL, never as "secure".
 * Exit code: 0 = every check passed, 1 = something failed, 2 = bad usage.
 *
 * Nothing is written: the write probes use empty bodies that the database
 * refuses before any row could be created.
 */

import { pathToFileURL } from 'node:url'

const PROTECTED_TABLES = ['registrations', 'ambassador_applications', 'admins', 'status_log', 'form_windows']
const PROTECTED_RPCS = [
  ['submit_registration', { payload: {} }],
  ['submit_ambassador_application', { payload: {} }],
  ['submit_registration_v2', { payload: {}, p_client_ip: '127.0.0.1' }],
  ['submit_ambassador_v2', { payload: {}, p_client_ip: '127.0.0.1' }],
  ['admin_stats', {}],
  ['admin_set_form_window', { p_form: 'registration', p_is_open: true, p_opens_at: null, p_closes_at: null }],
  ['admin_anonymise', { p_form: 'registration', p_ids: null, p_submitted_before: null }],
  // Migration 008: registering a team needs a signed-in account.
  ['submit_registration_public', { payload: {} }],
  ['submit_registration_v3', { payload: {}, p_client_ip: '127.0.0.1', p_user_id: null }],
  ['admin_sheet_sync_status', {}],
  // The Google Sheets export refuses a wrong token.
  ['sheet_export_pending', { p_token: '0'.repeat(64), p_limit: 1 }],
]

async function call(fetchImpl, url, init, timeoutMs) {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetchImpl(url, { ...init, signal: ctrl.signal })
    const text = await res.text()
    let json
    try {
      json = text ? JSON.parse(text) : undefined
    } catch {
      json = undefined
    }
    return { status: res.status, json, text }
  } catch (e) {
    return { status: 0, error: e?.name === 'AbortError' ? `timed out after ${timeoutMs} ms` : String(e?.cause?.code ?? e?.message ?? e) }
  } finally {
    clearTimeout(t)
  }
}

/** Explains any answer that is NOT the one we were looking for. */
function problem(r) {
  if (r.status === 0) return `could not reach the server (${r.error})`
  const code = r.json?.code
  if (r.status === 401 && !code) return 'the anon key was rejected (HTTP 401 with no database error) — check SUPABASE_ANON_KEY'
  if (code === 'PGRST301' || code === 'PGRST302' || /invalid api key|jwt/i.test(r.json?.message ?? r.text ?? ''))
    return 'the anon key was rejected — check SUPABASE_ANON_KEY'
  if (code === 'PGRST205' || code === '42P01') return 'table not found — have all migrations been applied? (cannot verify)'
  if (code === 'PGRST202' || code === '42883') return 'function not found — have all migrations been applied? (cannot verify)'
  if (r.status >= 500) return `server error HTTP ${r.status}${code ? ` (${code})` : ''}`
  if (r.status === 404) return 'not found (HTTP 404)'
  return `unexpected answer HTTP ${r.status}${code ? ` code ${code}` : ''}`
}

const isPermissionDenied = (r) => (r.status === 401 || r.status === 403) && r.json?.code === '42501'

export async function runChecks({ url, key, fetchImpl = fetch, timeoutMs = 15000 }) {
  const base = url.replace(/\/+$/, '')
  const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Accept: 'application/json' }
  const results = []
  const add = (name, pass, detail) => results.push({ name, pass, detail })

  // ---- Positive controls: prove the URL + key actually work. ----
  const mods = await call(fetchImpl, `${base}/rest/v1/modules?select=slug&limit=1`, { headers }, timeoutMs)
  if (mods.status === 200 && Array.isArray(mods.json) && mods.json.length > 0)
    add('Public data readable (modules) — proves URL and key work', true, `HTTP 200, ${mods.json.length} row`)
  else if (mods.status === 200)
    add('Public data readable (modules) — proves URL and key work', false, 'HTTP 200 but no modules rows — seed data missing, cannot trust the other checks')
  else add('Public data readable (modules) — proves URL and key work', false, problem(mods))

  const fs = await call(fetchImpl, `${base}/rest/v1/rpc/form_status`, { method: 'POST', headers, body: '{}' }, timeoutMs)
  if (fs.status === 200 && fs.json && typeof fs.json === 'object' && fs.json.forms?.registration)
    add('form_status() callable (migration 004 applied)', true, `registration open: ${fs.json.forms.registration.open}`)
  else add('form_status() callable (migration 004 applied)', false, fs.status === 200 ? 'HTTP 200 but unexpected body' : problem(fs))

  // ---- Negative checks: each must be refused with permission denied. ----
  for (const t of PROTECTED_TABLES) {
    const r = await call(fetchImpl, `${base}/rest/v1/${t}?select=*&limit=1`, { headers }, timeoutMs)
    if (isPermissionDenied(r)) add(`Read ${t} is blocked`, true, `HTTP ${r.status} permission denied`)
    else if (r.status === 200)
      add(`Read ${t} is blocked`, false, `EXPOSED: HTTP 200 (${Array.isArray(r.json) ? r.json.length : '?'} rows returned) — anon has SELECT access`)
    else add(`Read ${t} is blocked`, false, problem(r))
  }
  for (const t of ['registrations', 'ambassador_applications']) {
    const r = await call(fetchImpl, `${base}/rest/v1/${t}`, { method: 'POST', headers: { ...headers, Prefer: 'return=minimal' }, body: '{}' }, timeoutMs)
    if (isPermissionDenied(r)) add(`Direct insert into ${t} is blocked`, true, `HTTP ${r.status} permission denied`)
    else if (r.status >= 200 && r.status < 300) add(`Direct insert into ${t} is blocked`, false, `EXPOSED: HTTP ${r.status} — a row may have been created`)
    else add(`Direct insert into ${t} is blocked`, false, problem(r))
  }
  for (const [fn, args] of PROTECTED_RPCS) {
    const r = await call(fetchImpl, `${base}/rest/v1/rpc/${fn}`, { method: 'POST', headers, body: JSON.stringify(args) }, timeoutMs)
    if (isPermissionDenied(r)) add(`RPC ${fn} is blocked for the public`, true, `HTTP ${r.status} permission denied`)
    else if (r.status >= 200 && r.status < 300) add(`RPC ${fn} is blocked for the public`, false, `EXPOSED: HTTP ${r.status} — callable without CAPTCHA/admin`)
    else add(`RPC ${fn} is blocked for the public`, false, problem(r))
  }

  // ---- The Edge Function must refuse a fake CAPTCHA token. ----
  const sub = await call(
    fetchImpl,
    `${base}/functions/v1/submit`,
    { method: 'POST', headers, body: JSON.stringify({ form: 'registration', payload: {}, turnstileToken: 'fake-token-from-security-check' }) },
    timeoutMs,
  )
  if ((sub.status === 403 || sub.status === 400) && sub.json?.code === 'CAPTCHA')
    add('Edge Function rejects a fake CAPTCHA token', true, `HTTP ${sub.status} CAPTCHA`)
  else if (sub.status === 401 && sub.json?.code === 'AUTH_REQUIRED')
    add('Edge Function rejects a fake CAPTCHA token', true, 'HTTP 401 AUTH_REQUIRED (no signed-in account)')
  else if (sub.json?.code === 'CAPTCHA_UNAVAILABLE')
    add('Edge Function rejects a fake CAPTCHA token', false, 'TURNSTILE_SECRET_KEY is not set on the Edge Function (or Cloudflare unreachable)')
  else if (sub.status === 404) add('Edge Function rejects a fake CAPTCHA token', false, 'Edge Function "submit" is not deployed')
  else if (sub.status >= 200 && sub.status < 300) add('Edge Function rejects a fake CAPTCHA token', false, `EXPOSED: HTTP ${sub.status} — submission accepted without a real CAPTCHA`)
  else add('Edge Function rejects a fake CAPTCHA token', false, problem(sub))

  return { ok: results.every((r) => r.pass), results }
}

async function main() {
  const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL
  const key = process.env.SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_ANON_KEY
  if (!url || !key || !/^https?:\/\//.test(url)) {
    console.error('Set SUPABASE_URL and SUPABASE_ANON_KEY (the PUBLIC anon key — never the service_role key).')
    process.exit(2)
  }
  if (/service_role|^sb_secret_/.test(key) || /"role"\s*:\s*"service_role"/.test(decodeJwt(key))) {
    console.error('Refusing to run: that is a service_role / secret key. Use the public anon key.')
    process.exit(2)
  }
  const { ok, results } = await runChecks({ url, key })
  for (const r of results) console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.name}\n      ${r.detail}`)
  const failed = results.filter((r) => !r.pass).length
  console.log(ok ? `\nAll ${results.length} checks passed.` : `\n${failed} of ${results.length} checks FAILED.`)
  process.exit(ok ? 0 : 1)
}

function decodeJwt(k) {
  try {
    return Buffer.from(k.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString()
  } catch {
    return ''
  }
}

// Run main() only when started from the command line (works on Windows, macOS and Linux).
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
