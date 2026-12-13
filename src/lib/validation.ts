import type { FieldDef } from '../config/forms'
import { MODULES } from '../config/modules'

export type MemberValue = Record<string, string>
export type FieldValue = string | boolean | string[] | MemberValue[]
export type FormValues = Record<string, FieldValue>
export type FormErrors = Record<string, string>

// Identical rules to private.validate_value() in the database migration.
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
export const PHONE_RE = /^\+?[0-9][0-9 ()-]{6,19}$/
// Control characters are rejected (newline/tab allowed only in multi-line text).
const CONTROL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/
const CONTROL_SINGLE_LINE_RE = /[\u0000-\u001F\u007F]/

const validSlugs = new Set<string>(MODULES.map((m) => m.slug))

export function emptyValue(f: FieldDef): FieldValue {
  if (f.type === 'consent') return false
  if (f.type === 'modules') return []
  if (f.type === 'members') return Array.from({ length: f.minItems ?? 0 }, () => emptyMember(f))
  return ''
}
export function emptyMember(f: FieldDef): MemberValue {
  return Object.fromEntries((f.itemFields ?? []).map((i) => [i.name, '']))
}

export function validateField(field: FieldDef, raw: FieldValue | undefined, prefix = ''): string | null {
  const label = prefix + field.label
  switch (field.type) {
    case 'consent':
      if (field.required && raw !== true) return 'Please tick this box to continue.'
      return null
    case 'modules': {
      const list = Array.isArray(raw) ? (raw as string[]) : []
      const min = field.minItems ?? (field.required ? 1 : 0)
      const max = field.maxItems ?? MODULES.length
      if (list.length === 0) return `Please select at least one module (maximum ${max}).`
      if (list.length < min) return `Choose at least ${min} modules.`
      if (list.length > max) return `A team can select at most ${max} modules. You selected ${list.length}.`
      if (new Set(list).size !== list.length) return 'Each module can only be chosen once.'
      if (list.some((s) => !validSlugs.has(s))) return 'One of the selected modules is not recognised.'
      return null
    }
    case 'members': {
      const list = Array.isArray(raw) ? (raw as MemberValue[]) : []
      const min = field.minItems ?? 0
      const max = field.maxItems ?? 50
      if (list.length < min || list.length > max) return `Add between ${min} and ${max} team members.`
      for (let i = 0; i < list.length; i++) {
        for (const sub of field.itemFields ?? []) {
          const err = validateField(sub, list[i]?.[sub.name] ?? '', `Member ${i + 2}: `)
          if (err) return err
        }
      }
      return null
    }
    default: {
      const value = typeof raw === 'string' ? raw.trim() : ''
      if (!value) return field.required ? `${label} is required.` : null
      if ((field.type === 'textarea' ? CONTROL_RE : CONTROL_SINGLE_LINE_RE).test(value))
        return `${label} contains characters that are not allowed.`
      if (field.minLength && value.length < field.minLength) return `${label} must be at least ${field.minLength} characters.`
      if (field.maxLength && value.length > field.maxLength) return `${label} must be at most ${field.maxLength} characters.`
      if (field.type === 'email' && !EMAIL_RE.test(value.toLowerCase())) return 'Enter a valid email address, e.g. name@example.com.'
      if (field.type === 'tel' && !PHONE_RE.test(value)) return 'Enter a valid phone number (digits, spaces, +, - and brackets only).'
      if (field.type === 'select' && !field.options?.some((o) => o.value === value)) return `Choose one of the listed options for ${label.toLowerCase()}.`
      return null
    }
  }
}

export function validateForm(fields: FieldDef[], values: FormValues): FormErrors {
  const errors: FormErrors = {}
  for (const f of fields) {
    const err = validateField(f, values[f.name])
    if (err) errors[f.name] = err
  }
  // Same rule as the database: every person in a team needs a different email.
  const membersField = fields.find((f) => f.type === 'members')
  if (membersField && !errors[membersField.name] && !errors.email) {
    const seen = new Set<string>()
    const emails = [values.email, ...((values[membersField.name] as MemberValue[]) ?? []).map((m) => m?.email)]
    for (const e of emails) {
      const v = typeof e === 'string' ? e.trim().toLowerCase() : ''
      if (!v) continue
      if (seen.has(v)) {
        errors[membersField.name] = `Each person in the team needs a different email address: ${v} is used more than once.`
        break
      }
      seen.add(v)
    }
  }
  return errors
}

function clean(f: FieldDef, v: FieldValue | undefined): unknown {
  if (f.type === 'consent') return v === true
  if (f.type === 'modules') return Array.isArray(v) ? v : []
  if (f.type === 'members')
    return ((v as MemberValue[]) ?? []).map((m) =>
      Object.fromEntries(
        (f.itemFields ?? []).map((s) => {
          const v = String(m?.[s.name] ?? '').trim()
          return [s.name, s.type === 'email' ? v.toLowerCase() : v]
        }),
      ),
    )
  const s = typeof v === 'string' ? v.trim() : ''
  return f.type === 'email' ? s.toLowerCase() : s
}

/** Exactly the fields the database accepts — nothing more. Empty optional text is omitted. */
export function buildPayload(fields: FieldDef[], values: FormValues): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const f of fields) {
    const v = clean(f, values[f.name])
    if (v === '' && !f.required) continue
    out[f.name] = v
  }
  return out
}
