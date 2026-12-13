import { describe, expect, it, vi } from 'vitest'
import { clientIp, handle, verifyWithCloudflare, type Deps } from './handler'

const ORIGIN = 'https://epsilon-2026.vercel.app'
const USER_TOKEN = 'user-access-token-0123456789'
const mkDeps = (over: Partial<Deps> = {}): Deps & { rpc: ReturnType<typeof vi.fn> } => {
  const rpc = vi.fn(async () => ({ data: { ok: true, id: 'EPS27-ABCDEF' }, error: null }))
  return {
    allowedOrigins: [ORIGIN],
    verifyTurnstile: vi.fn(async () => ({ success: true, action: 'registration', hostname: 'epsilon-2026.vercel.app' })),
    callRpc: rpc,
    verifyUser: vi.fn(async (t: string) => (t === USER_TOKEN ? 'a0000000-0000-4000-8000-000000000001' : null)),
    rpc,
    ...over,
  }
}
const req = (body: unknown, headers: Record<string, string> = {}, method = 'POST') =>
  new Request('https://x.supabase.co/functions/v1/submit', {
    method,
    headers: { 'content-type': 'application/json', origin: ORIGIN, 'cf-connecting-ip': '203.0.113.9', authorization: `Bearer ${USER_TOKEN}`, ...headers },
    body: method === 'POST' ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
  })
const good = { form: 'registration', payload: { team_name: 'X' }, turnstileToken: 'tok-1234567890' }

describe('submit edge function', () => {
  it('verifies the CAPTCHA, then calls the service-role RPC with the platform IP', async () => {
    const d = mkDeps()
    const res = await handle(req(good), d)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, id: 'EPS27-ABCDEF' })
    expect(d.verifyTurnstile).toHaveBeenCalledWith('tok-1234567890', '203.0.113.9')
    expect(d.rpc).toHaveBeenCalledWith('submit_registration_v3', {
      payload: { team_name: 'X' },
      p_client_ip: '203.0.113.9',
      p_user_id: 'a0000000-0000-4000-8000-000000000001',
    })
    expect(res.headers.get('access-control-allow-origin')).toBe(ORIGIN)
  })
  it('team registration needs a valid signed-in account', async () => {
    for (const auth of ['', 'Bearer ', 'Bearer not-a-real-user-token-xyz', 'Basic abc']) {
      const d = mkDeps()
      const res = await handle(req(good, { authorization: auth }), d)
      expect(res.status).toBe(401)
      expect((await res.json()).code).toBe('AUTH_REQUIRED')
      expect(d.rpc).not.toHaveBeenCalled()
    }
  })
  it('the ambassador form does not need an account', async () => {
    const d = mkDeps({ verifyTurnstile: vi.fn(async () => ({ success: true, action: 'ambassador' })) })
    const res = await handle(req({ form: 'ambassador', payload: { full_name: 'A' }, turnstileToken: 'tok-1234567890' }, { authorization: '' }), d)
    expect(res.status).toBe(200)
    expect(d.rpc).toHaveBeenCalledWith('submit_ambassador_v2', { payload: { full_name: 'A' }, p_client_ip: '203.0.113.9' })
  })
  it('rejects a missing CAPTCHA token without touching the database', async () => {
    const d = mkDeps()
    const res = await handle(req({ form: 'registration', payload: {} }), d)
    expect(res.status).toBe(400)
    expect((await res.json()).code).toBe('CAPTCHA')
    expect(d.rpc).not.toHaveBeenCalled()
  })
  it('rejects a failed CAPTCHA', async () => {
    const d = mkDeps({ verifyTurnstile: vi.fn(async () => ({ success: false, 'error-codes': ['invalid-input-response'] })) })
    const res = await handle(req(good), d)
    expect(res.status).toBe(403)
    expect(d.rpc).not.toHaveBeenCalled()
  })
  it('rejects a CAPTCHA solved for the other form', async () => {
    const d = mkDeps({ verifyTurnstile: vi.fn(async () => ({ success: true, action: 'ambassador' })) })
    expect((await handle(req(good), d)).status).toBe(403)
  })
  it('reports Cloudflare outages as unavailable, not as success', async () => {
    const d = mkDeps({ verifyTurnstile: vi.fn(async () => { throw new Error('down') }) })
    const res = await handle(req(good), d)
    expect(res.status).toBe(503)
    expect(d.rpc).not.toHaveBeenCalled()
  })
  it('rejects unknown origins, methods, content types, bad JSON, extra fields and oversized bodies', async () => {
    const d = mkDeps()
    expect((await handle(req(good, { origin: 'https://evil.example' }), d)).status).toBe(403)
    expect((await handle(req(good, {}, 'GET'), d)).status).toBe(405)
    expect((await handle(req(good, { 'content-type': 'text/plain' }), d)).status).toBe(415)
    expect((await handle(req('{not json'), d)).status).toBe(400)
    expect((await handle(req({ ...good, role: 'service_role' }), d)).status).toBe(400)
    expect((await handle(req({ ...good, form: 'admins' }), d)).status).toBe(400)
    expect((await handle(req({ ...good, payload: [1] }), d)).status).toBe(400)
    expect((await handle(req({ ...good, payload: { x: 'y'.repeat(40000) } }), d)).status).toBe(413)
    expect(d.rpc).not.toHaveBeenCalled()
  })
  it('answers CORS preflight only for allowed origins', async () => {
    const d = mkDeps()
    expect((await handle(req(null, {}, 'OPTIONS'), d)).status).toBe(204)
    expect((await handle(req(null, { origin: 'https://evil.example' }, 'OPTIONS'), d)).status).toBe(403)
  })
  it('turns database errors into a 502 instead of a fake success', async () => {
    const d = mkDeps({ callRpc: vi.fn(async () => ({ data: null, error: { message: 'boom' } })) })
    const res = await handle(req(good), d)
    expect(res.status).toBe(502)
    expect((await res.json()).ok).toBe(false)
  })
  it('never trusts the first (client-controlled) X-Forwarded-For entry', () => {
    expect(clientIp(new Headers({ 'x-forwarded-for': '6.6.6.6, 198.51.100.7' }))).toBe('198.51.100.7')
    expect(clientIp(new Headers({ 'cf-connecting-ip': '203.0.113.1', 'x-forwarded-for': '6.6.6.6' }))).toBe('203.0.113.1')
    expect(clientIp(new Headers({ 'x-forwarded-for': '<script>' }))).toBeNull()
    expect(clientIp(new Headers())).toBeNull()
  })
  it('sends secret, token and IP to Cloudflare siteverify', async () => {
    const f = vi.fn(async (_u: string | URL | Request, init?: RequestInit) => {
      const p = init!.body as URLSearchParams
      expect(p.get('secret')).toBe('s3cret')
      expect(p.get('response')).toBe('tok')
      expect(p.get('remoteip')).toBe('1.2.3.4')
      return new Response(JSON.stringify({ success: true }))
    })
    expect(await verifyWithCloudflare('s3cret', 'tok', '1.2.3.4', f as unknown as typeof fetch)).toEqual({ success: true })
    await expect(verifyWithCloudflare('s', 't', null, (async () => new Response('x', { status: 500 })) as unknown as typeof fetch)).rejects.toThrow()
  })
})
