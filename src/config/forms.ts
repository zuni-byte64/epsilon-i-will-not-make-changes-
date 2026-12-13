/**
 * FORM FIELDS
 * -----------
 * The single source of truth is `form-rules.json`. The SAME JSON is stored in
 * the database (private.form_rules) and the database validates every
 * submission against it, so the website and the server always agree.
 *
 * To change fields: edit form-rules.json, then copy it into a NEW migration
 * (see supabase/migrations/*_hardening.sql for the pattern). `npm test`
 * fails if the JSON in the latest migration differs from this file.
 */
import rules from './form-rules.json'
import { MODULES } from './modules'

export type FieldType = 'text' | 'email' | 'tel' | 'textarea' | 'select' | 'modules' | 'members' | 'consent'

export interface FieldDef {
  name: string
  label: string
  type: FieldType
  required: boolean
  /** Stored in its own database column (otherwise in the `extra` JSON). */
  column?: boolean
  placeholder?: string
  help?: string
  maxLength?: number
  minLength?: number
  minItems?: number
  maxItems?: number
  options?: { value: string; label: string }[]
  itemFields?: FieldDef[]
  autoComplete?: string
  linkText?: string
  linkHref?: string
  labelAfter?: string
  span?: 'full' | 'half'
}

export const FORM_RULES_VERSION: string = rules.version
export const REGISTRATION_FIELDS = rules.registration.fields as FieldDef[]
export const AMBASSADOR_FIELDS = rules.ambassador.fields as FieldDef[]
export const MODULE_OPTIONS = MODULES.map((m) => ({ value: m.slug, label: m.name }))

/** Readable study level (e.g. "grade-8" → "Grade 8"), including retired values. */
const RETIRED_LEVELS: Record<string, string> = { 'below-o-level': 'Lower than O-Level', 'grade-8': 'Grade 8', 'grade-9': 'Grade 9' }
export function levelLabel(value: string | null | undefined): string {
  if (!value) return ''
  const opts = REGISTRATION_FIELDS.find((f) => f.name === 'captain_level')?.options ?? []
  return opts.find((o) => o.value === value)?.label ?? RETIRED_LEVELS[value] ?? value
}
