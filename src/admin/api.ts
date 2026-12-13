import { getSupabase } from '../lib/supabase'
import { AMBASSADOR_FIELDS, REGISTRATION_FIELDS, levelLabel, type FieldDef } from '../config/forms'
import { feeTierAt, formatRs } from '../config/event'
import { moduleName } from '../config/modules'

export type Kind = 'registrations' | 'ambassadors'

export interface RecordRow {
  id: string
  code: string
  full_name: string
  email: string
  phone: string
  institution: string
  modules?: string[]
  team_name?: string | null
  team_size?: number | null
  members?: { full_name: string; level: string; email?: string; phone?: string }[] | null
  motivation?: string
  agree_rules?: boolean | null
  agree_terms?: boolean | null
  guardian_consent?: boolean | null
  consent_version?: string | null
  anonymised_at?: string | null
  extra: Record<string, string | boolean>
  status: string
  admin_notes: string | null
  user_agent: string | null
  created_at: string
  updated_at: string
}

export const KINDS: Record<Kind, { table: string; codeCol: string; statuses: string[]; fields: FieldDef[]; label: string }> = {
  registrations: {
    table: 'registrations',
    codeCol: 'registration_code',
    statuses: ['pending', 'confirmed', 'waitlisted', 'rejected', 'cancelled'],
    fields: REGISTRATION_FIELDS,
    label: 'Registrations',
  },
  ambassadors: {
    table: 'ambassador_applications',
    codeCol: 'application_code',
    statuses: ['pending', 'shortlisted', 'accepted', 'rejected'],
    fields: AMBASSADOR_FIELDS,
    label: 'Ambassadors',
  },
}

export interface Filters {
  q: string
  status: string
  module: string
  from: string
  to: string
  sort: 'newest' | 'oldest' | 'name'
}
export const EMPTY_FILTERS: Filters = { q: '', status: '', module: '', from: '', to: '', sort: 'newest' }

export const PAGE_SIZE = 25

function normalise(kind: Kind, r: Record<string, unknown>): RecordRow {
  return { ...(r as unknown as RecordRow), code: r[KINDS[kind].codeCol] as string }
}

function buildQuery(kind: Kind, f: Filters, opts: { count?: boolean } = {}) {
  const cfg = KINDS[kind]
  let q = getSupabase().from(cfg.table).select('*', opts.count ? { count: 'exact' } : undefined)
  if (f.status) q = q.eq('status', f.status)
  if (f.module && kind === 'registrations') q = q.contains('modules', [f.module])
  if (f.from) q = q.gte('created_at', new Date(f.from + 'T00:00:00').toISOString())
  if (f.to) q = q.lte('created_at', new Date(f.to + 'T23:59:59.999').toISOString())
  // Strip characters that have meaning in PostgREST filter syntax.
  const term = f.q.replace(/[,()*%\\:"]/g, ' ').trim()
  if (term) {
    const like = `%${term}%`
    const cols = ['full_name', 'email', 'phone', 'institution', cfg.codeCol, ...(kind === 'registrations' ? ['team_name'] : [])]
    q = q.or(cols.map((c) => `${c}.ilike.${like}`).join(','))
  }
  if (f.sort === 'name') q = q.order('full_name', { ascending: true })
  else q = q.order('created_at', { ascending: f.sort === 'oldest' })
  return q
}

export async function fetchPage(kind: Kind, f: Filters, page: number) {
  const fromIdx = page * PAGE_SIZE
  const { data, error, count } = await buildQuery(kind, f, { count: true }).range(fromIdx, fromIdx + PAGE_SIZE - 1)
  if (error) throw new Error(error.message)
  return { rows: (data ?? []).map((r) => normalise(kind, r)), total: count ?? 0 }
}

export async function fetchAll(kind: Kind, f: Filters): Promise<RecordRow[]> {
  const out: RecordRow[] = []
  for (let page = 0; page < 200; page++) {
    const { data, error } = await buildQuery(kind, f).range(page * 1000, page * 1000 + 999)
    if (error) throw new Error(error.message)
    out.push(...(data ?? []).map((r) => normalise(kind, r)))
    if (!data || data.length < 1000) break
  }
  return out
}

export async function updateRecord(kind: Kind, id: string, patch: { status: string; admin_notes: string }) {
  const { data, error } = await getSupabase()
    .from(KINDS[kind].table)
    .update({ status: patch.status, admin_notes: patch.admin_notes || null })
    .eq('id', id)
    .select()
    .single()
  if (error) throw new Error(error.message)
  return normalise(kind, data)
}

export async function fetchHistory(id: string) {
  const { data, error } = await getSupabase()
    .from('status_log')
    .select('old_status,new_status,changed_at')
    .eq('record_id', id)
    .order('changed_at', { ascending: false })
  if (error) throw new Error(error.message)
  return data as { old_status: string; new_status: string; changed_at: string }[]
}

export interface Stats {
  total: number
  participants: number
  today: number
  by_status: Record<string, number>
  by_module: Record<string, number>
  by_day: { day: string; n: number }[]
  ambassadors: { total: number; by_status: Record<string, number> }
}

export async function fetchStats(): Promise<Stats> {
  const { data, error } = await getSupabase().rpc('admin_stats')
  if (error) throw new Error(error.message)
  return data as Stats
}

/** Columns used for CSV export: fixed columns + every configurable extra field. */
export function csvColumns(kind: Kind) {
  const cfg = KINDS[kind]
  const extras = cfg.fields.filter((f) => !f.column).map((f) => ({ key: `x_${f.name}`, label: f.label }))
  return [
    { key: 'code', label: 'ID' },
    ...(kind === 'registrations' ? [{ key: 'team_name', label: 'Team name' }, { key: 'team_size', label: 'Team size' }] : []),
    { key: 'full_name', label: kind === 'registrations' ? 'Team leader' : 'Full name' },
    { key: 'email', label: 'Email' },
    { key: 'phone', label: 'Phone' },
    { key: 'institution', label: 'Institution' },
    ...(kind === 'registrations'
      ? [
          { key: 'members_named', label: 'Other members (name, level, email, phone)' },
          { key: 'modules_named', label: 'Modules' },
          { key: 'fee_tier', label: 'Per-delegate rate at submission' },
        ]
      : [{ key: 'motivation', label: 'Motivation' }]),
    ...extras,
    { key: 'consents', label: 'Consents (rules / privacy / guardian)' },
    { key: 'status', label: 'Status' },
    { key: 'admin_notes', label: 'Admin notes' },
    { key: 'created_at', label: 'Submitted at' },
  ]
}

/** Per-delegate rate in force when the registration was saved (server time, created_at). No totals are calculated. */
export function feeFor(r: Pick<RecordRow, 'created_at' | 'team_size'>) {
  if (r.team_size == null) return { fee_tier: '' }
  const tier = feeTierAt(new Date(r.created_at))
  return { fee_tier: `${tier.label} (${formatRs(tier.price)} per delegate)` }
}

const yn = (v: boolean | null | undefined) => (v === true ? 'yes' : v === false ? 'no' : '—')
export function flattenForCsv(rows: RecordRow[]) {
  return rows.map((r) => {
    const flat: Record<string, unknown> = {
      ...r,
      modules_named: r.modules?.map(moduleName),
      members_named: r.members?.map((m) => [m.full_name, levelLabel(m.level), m.email, m.phone].filter(Boolean).join(', ')),
      ...feeFor(r),
      consents: `${yn(r.agree_rules)} / ${yn(r.agree_terms)} / ${yn(r.guardian_consent)}`,
    }
    for (const [k, v] of Object.entries(r.extra ?? {})) flat[`x_${k}`] = k === 'captain_level' ? levelLabel(String(v)) : v
    return flat
  })
}

// ---------- Registration windows & data retention ----------
export interface FormWindow {
  form: 'registration' | 'ambassador'
  is_open: boolean
  opens_at: string | null
  closes_at: string | null
  updated_at: string
}

export async function fetchWindows(): Promise<FormWindow[]> {
  const { data, error } = await getSupabase().from('form_windows').select('form,is_open,opens_at,closes_at,updated_at').order('form')
  if (error) throw new Error(error.message)
  return data as FormWindow[]
}

export async function saveWindow(w: Pick<FormWindow, 'form' | 'is_open' | 'opens_at' | 'closes_at'>) {
  const { error } = await getSupabase().rpc('admin_set_form_window', {
    p_form: w.form,
    p_is_open: w.is_open,
    p_opens_at: w.opens_at,
    p_closes_at: w.closes_at,
  })
  if (error) throw new Error(error.message)
}

export async function anonymise(form: 'registration' | 'ambassador', opts: { ids?: string[]; before?: string }): Promise<number> {
  const { data, error } = await getSupabase().rpc('admin_anonymise', {
    p_form: form,
    p_ids: opts.ids ?? null,
    p_submitted_before: opts.before ?? null,
  })
  if (error) throw new Error(error.message)
  return data as number
}
