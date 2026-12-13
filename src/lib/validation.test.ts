import { describe, expect, it } from 'vitest'
import { AMBASSADOR_FIELDS, MODULE_OPTIONS, REGISTRATION_FIELDS } from '../config/forms'
import { csvCell, toCsv } from './csv'
import { buildPayload, emptyValue, validateForm, type FormValues } from './validation'

const member = (n: number) => ({ full_name: `Member ${n}`, level: 'a-level', email: `member${n}@example.com`, phone: `+92 300 00000${n}` })
function team(overrides: Partial<FormValues> = {}): FormValues {
  const v: FormValues = Object.fromEntries(REGISTRATION_FIELDS.map((f) => [f.name, emptyValue(f)]))
  return {
    ...v,
    team_name: 'Strange Attractors',
    full_name: 'Ayesha Khan',
    captain_level: 'a-level',
    email: 'Captain@Example.com ',
    phone: '+92 300 1234567',
    institution: 'Karachi Grammar School',
    members: [member(2), member(3), member(4), member(5)],
    modules: [readModules()[0]],
    agree_rules: true,
    agree_terms: true,
    guardian_consent: true,
    ...overrides,
  }
}
function readModules(): string[] {
  return MODULE_OPTIONS.map((o) => o.value)
}

describe('team registration validation', () => {
  it('accepts a valid team of 5 (team leader + 4)', () => {
    expect(validateForm(REGISTRATION_FIELDS, team())).toEqual({})
  })
  it('accepts a team of 7 (team leader + 6)', () => {
    expect(validateForm(REGISTRATION_FIELDS, team({ members: [2, 3, 4, 5, 6, 7].map(member) }))).toEqual({})
  })
  it('rejects teams smaller than 4 or larger than 7 — no individual entries; accepts 4 (team leader + 3)', () => {
    expect(validateForm(REGISTRATION_FIELDS, team({ members: [] })).members).toBeTruthy()
    expect(validateForm(REGISTRATION_FIELDS, team({ members: [2, 3].map(member) })).members).toBeTruthy()
    expect(validateForm(REGISTRATION_FIELDS, team({ members: [2, 3, 4].map(member) })).members).toBeUndefined()
    expect(validateForm(REGISTRATION_FIELDS, team({ members: [2, 3, 4, 5, 6, 7, 8].map(member) })).members).toBeTruthy()
  })
  it('rejects an incomplete member and an invalid member level', () => {
    expect(validateForm(REGISTRATION_FIELDS, team({ members: [member(2), member(3), member(4), { ...member(5), full_name: '' }] })).members).toMatch(/Member 5/)
    expect(validateForm(REGISTRATION_FIELDS, team({ members: [member(2), member(3), member(4), { ...member(5), level: 'phd' }] })).members).toBeTruthy()
  })
  it('requires a valid email and contact number for every member', () => {
    expect(validateForm(REGISTRATION_FIELDS, team({ members: [member(2), member(3), member(4), { ...member(5), email: '' }] })).members).toMatch(/Member 5/)
    expect(validateForm(REGISTRATION_FIELDS, team({ members: [member(2), member(3), member(4), { ...member(5), email: 'nope' }] })).members).toBeTruthy()
    expect(validateForm(REGISTRATION_FIELDS, team({ members: [member(2), member(3), member(4), { ...member(5), phone: '' }] })).members).toBeTruthy()
    expect(validateForm(REGISTRATION_FIELDS, team({ members: [member(2), member(3), member(4), { ...member(5), phone: 'call me' }] })).members).toBeTruthy()
  })
  it('rejects the same email twice inside one team (any letter case)', () => {
    expect(validateForm(REGISTRATION_FIELDS, team({ members: [member(2), member(3), member(4), { ...member(5), email: 'MEMBER2@example.com' }] })).members).toBeTruthy()
    expect(validateForm(REGISTRATION_FIELDS, team({ members: [member(2), member(3), member(4), { ...member(5), email: 'captain@example.com' }] })).members).toBeTruthy()
  })
  it('lower-cases member emails in the payload', () => {
    const p = buildPayload(REGISTRATION_FIELDS, team({ members: [member(2), member(3), member(4), { ...member(5), email: ' Mixed@Example.COM ' }] }))
    expect((p.members as { email: string }[])[3].email).toBe('mixed@example.com')
  })
  it('allows 1 module up to all 7', () => {
    const all = readModules()
    expect(all.length).toBe(7)
    expect(validateForm(REGISTRATION_FIELDS, team({ modules: [] })).modules).toMatch(/at least one module/)
    expect(validateForm(REGISTRATION_FIELDS, team({ modules: all.slice(0, 1) })).modules).toBeUndefined()
    expect(validateForm(REGISTRATION_FIELDS, team({ modules: all.slice(0, 4) })).modules).toBeUndefined()
    expect(validateForm(REGISTRATION_FIELDS, team({ modules: all })).modules).toBeUndefined()
    expect(validateForm(REGISTRATION_FIELDS, team({ modules: [all[0], all[0]] })).modules).toBeTruthy()
    expect(validateForm(REGISTRATION_FIELDS, team({ modules: ['not-a-module'] })).modules).toBeTruthy()
  })
  it('requires every consent to be exactly true', () => {
    for (const name of ['agree_rules', 'agree_terms', 'guardian_consent']) {
      expect(validateForm(REGISTRATION_FIELDS, team({ [name]: false }))[name]).toBeTruthy()
      expect(validateForm(REGISTRATION_FIELDS, team({ [name]: 'true' as never }))[name]).toBeTruthy()
    }
  })
  it('rejects dropdown values that are not offered', () => {
    expect(validateForm(REGISTRATION_FIELDS, team({ captain_level: 'professor' })).captain_level).toBeTruthy()
  })
  it('enforces lengths and rejects control characters', () => {
    expect(validateForm(REGISTRATION_FIELDS, team({ team_name: 'x' })).team_name).toBeTruthy()
    expect(validateForm(REGISTRATION_FIELDS, team({ team_name: 'x'.repeat(61) })).team_name).toBeTruthy()
    expect(validateForm(REGISTRATION_FIELDS, team({ full_name: 'Bad\u0000Name' })).full_name).toBeTruthy()
    expect(validateForm(REGISTRATION_FIELDS, team({ email: 'not-an-email' })).email).toBeTruthy()
  })
  it('builds a payload with exactly the known fields, trimmed and normalised', () => {
    const p = buildPayload(REGISTRATION_FIELDS, { ...team(), injected: 'x' } as FormValues)
    expect(Object.keys(p).sort()).toEqual(REGISTRATION_FIELDS.filter((f) => f.required).map((f) => f.name).sort())
    expect(p.email).toBe('captain@example.com')
    expect(p.agree_rules).toBe(true)
    expect(p).not.toHaveProperty('injected')
    expect(p).not.toHaveProperty('notes') // optional & empty → omitted
  })
})

describe('ambassador validation', () => {
  const base: FormValues = {
    ...Object.fromEntries(AMBASSADOR_FIELDS.map((f) => [f.name, emptyValue(f)])),
    full_name: 'Hamza Ali',
    email: 'hamza@example.com',
    phone: '03001234567',
    institution: 'NED University',
    motivation: 'I want to help bring more schools into Epsilon this year.',
    agree_rules: true,
    agree_terms: true,
    guardian_consent: true,
  }
  it('accepts a valid application', () => expect(validateForm(AMBASSADOR_FIELDS, base)).toEqual({}))
  it('rejects a short motivation and false consent', () => {
    expect(validateForm(AMBASSADOR_FIELDS, { ...base, motivation: 'too short' }).motivation).toBeTruthy()
    expect(validateForm(AMBASSADOR_FIELDS, { ...base, agree_terms: false }).agree_terms).toBeTruthy()
  })
})

describe('CSV export', () => {
  it('always quotes and escapes quotes', () => {
    expect(csvCell('plain')).toBe('"plain"')
    expect(csvCell('say "hi"')).toBe('"say ""hi"""')
    expect(csvCell(null)).toBe('""')
  })
  it.each([
    ['=1+1'],
    ['+1'],
    ['-1'],
    ['@SUM(A1)'],
    ['  =HYPERLINK("x")'],
    [' =1'],
    ['​=1'],
    ['﻿=1'],
    ['＝1+1'],
    ['＋1'],
    ['\t=1'],
    ['\r=1'],
    ['\n=1'],
  ])('neutralises formula start %j', (input) => {
    const out = csvCell(input)
    expect(out.startsWith(`"'`)).toBe(true)
  })
  it('removes control characters, including ones hidden before a formula', () => {
    const out = csvCell('\u0001\u0007=cmd')
    expect(out).toBe(`"'=cmd"`)
    expect(csvCell('a\u0000b')).toBe('"ab"')
  })
  it('does not alter ordinary text or phone numbers inside text', () => {
    expect(csvCell('Ayesha Khan')).toBe('"Ayesha Khan"')
    expect(csvCell('Team A-1')).toBe('"Team A-1"')
  })
  it('joins arrays and starts the file with a BOM', () => {
    const csv = toCsv([{ m: ['a', 'b'] }], [{ key: 'm', label: 'Modules' }])
    expect(csv).toBe('﻿"Modules"\r\n"a; b"')
  })
})
