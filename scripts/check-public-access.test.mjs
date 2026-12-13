import { createServer } from 'node:http'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { runChecks } from './check-public-access.mjs'

// A fake Supabase whose behaviour is switched per test.
let scenario = 'secure'
const send = (res, status, body) => {
  res.writeHead(status, { 'content-type': 'application/json' })
  res.end(body === undefined ? '' : JSON.stringify(body))
}
const denied = (res) => send(res, 401, { code: '42501', message: 'permission denied' })

const server = createServer((req, res) => {
  const u = new URL(req.url, 'http://x')
  const p = u.pathname
  if (scenario === 'badkey') return send(res, 401, { message: 'Invalid API key' })
  if (scenario === 'server500') return send(res, 500, { message: 'boom' })
  if (p === '/rest/v1/modules') return send(res, 200, [{ slug: 'a' }])
  if (p === '/rest/v1/rpc/form_status') {
    if (scenario === 'missing') return send(res, 404, { code: 'PGRST202', message: 'Could not find the function' })
    return send(res, 200, { server_time: 'now', forms: { registration: { open: true }, ambassador: { open: true } } })
  }
  if (p === '/functions/v1/submit') {
    if (scenario === 'nocaptcha') return send(res, 200, { ok: true, id: 'EPS-1' })
    return send(res, 403, { ok: false, code: 'CAPTCHA' })
  }
  if (p.startsWith('/rest/v1/rpc/')) return denied(res)
  if (p.startsWith('/rest/v1/')) {
    if (scenario === 'missing') return send(res, 404, { code: 'PGRST205', message: 'Could not find the table' })
    if (scenario === 'exposed' && p === '/rest/v1/registrations' && req.method === 'GET') return send(res, 200, [])
    return denied(res)
  }
  send(res, 404, {})
})

let url = ''
beforeAll(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  url = `http://127.0.0.1:${server.address().port}`
})
afterAll(() => new Promise((r) => server.close(r)))

const run = async (s, u) => {
  scenario = s
  return runChecks({ url: u ?? url, key: 'anon', timeoutMs: 3000 })
}

describe('check-public-access', () => {
  it('passes only for a correctly locked-down project', async () => {
    const r = await run('secure')
    expect(r.results.filter((x) => !x.pass)).toEqual([])
    expect(r.ok).toBe(true)
    expect(r.results.length).toBe(21)
  })
  it('fails on a wrong anon key (401 without a database error)', async () => {
    const r = await run('badkey')
    expect(r.ok).toBe(false)
    expect(r.results.every((x) => !x.pass)).toBe(true)
    expect(r.results[0].detail).toMatch(/key/)
  })
  it('fails when tables/functions are missing', async () => {
    const r = await run('missing')
    expect(r.ok).toBe(false)
    expect(r.results.find((x) => x.name.startsWith('Read registrations')).detail).toMatch(/not found/)
  })
  it('fails on server errors', async () => {
    const r = await run('server500')
    expect(r.ok).toBe(false)
    expect(r.results.some((x) => /server error/.test(x.detail))).toBe(true)
  })
  it('fails when the server cannot be reached', async () => {
    const r = await run('secure', 'http://127.0.0.1:1')
    expect(r.ok).toBe(false)
    expect(r.results.every((x) => /could not reach/.test(x.detail))).toBe(true)
  })
  it('flags a table that answers 200 [] as exposed', async () => {
    const r = await run('exposed')
    expect(r.ok).toBe(false)
    expect(r.results.find((x) => x.name === 'Read registrations is blocked').detail).toMatch(/EXPOSED/)
  })
  it('flags an Edge Function that accepts a fake CAPTCHA', async () => {
    const r = await run('nocaptcha')
    expect(r.ok).toBe(false)
    expect(r.results.at(-1).detail).toMatch(/EXPOSED/)
  })
})
