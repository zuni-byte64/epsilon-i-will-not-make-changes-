import { describe, expect, it } from 'vitest'
import { normaliseSupabaseUrl as n } from './env'

const REF = 'abcdefghijklmnopqrst'
describe('normaliseSupabaseUrl', () => {
  it('keeps a correct project URL', () => expect(n(`https://${REF}.supabase.co`)).toBe(`https://${REF}.supabase.co`))
  it('drops a trailing slash and API paths', () => {
    for (const v of [`https://${REF}.supabase.co/`, `https://${REF}.supabase.co/rest/v1/`, `https://${REF}.supabase.co/auth/v1`, ` "https://${REF}.supabase.co/rest/v1" `])
      expect(n(v)).toBe(`https://${REF}.supabase.co`)
  })
  it('adds https:// when it is missing', () => expect(n(`${REF}.supabase.co`)).toBe(`https://${REF}.supabase.co`))
  it('turns a dashboard link into the project URL', () =>
    expect(n(`https://supabase.com/dashboard/project/${REF}/settings/api`)).toBe(`https://${REF}.supabase.co`))
  it('keeps custom domains and local URLs (origin only)', () => {
    expect(n('https://api.example.org/rest/v1')).toBe('https://api.example.org')
    expect(n('http://localhost:54321/')).toBe('http://localhost:54321')
  })
  it('empty → undefined', () => expect(n('  ')).toBeUndefined())
})
