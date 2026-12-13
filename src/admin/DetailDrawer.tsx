import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { moduleName } from '../config/modules'
import { levelLabel } from '../config/forms'
import { anonymise, feeFor, fetchHistory, KINDS, updateRecord, type Kind, type RecordRow } from './api'

export default function DetailDrawer({ kind, record, onClose, onSaved, onAnonymised }: { kind: Kind; record: RecordRow; onClose: () => void; onSaved: (r: RecordRow) => void; onAnonymised: () => void }) {
  const cfg = KINDS[kind]
  const [status, setStatus] = useState(record.status)
  const [notes, setNotes] = useState(record.admin_notes ?? '')
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [history, setHistory] = useState<{ old_status: string; new_status: string; changed_at: string }[]>([])
  const closeBtn = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    setStatus(record.status)
    setNotes(record.admin_notes ?? '')
    fetchHistory(record.id).then(setHistory).catch(() => setHistory([]))
  }, [record])

  useEffect(() => {
    closeBtn.current?.focus()
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])

  async function save() {
    setSaving(true)
    setMsg(null)
    try {
      const r = await updateRecord(kind, record.id, { status, admin_notes: notes })
      onSaved(r)
      setMsg({ ok: true, text: 'Saved.' })
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message })
    } finally {
      setSaving(false)
    }
  }

  async function anonymiseOne() {
    if (!window.confirm('Permanently remove the personal data in this record? This cannot be undone.')) return
    setSaving(true)
    setMsg(null)
    try {
      await anonymise(kind === 'registrations' ? 'registration' : 'ambassador', { ids: [record.id] })
      onAnonymised()
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message })
    } finally {
      setSaving(false)
    }
  }

  const yn = (v: boolean | null | undefined) => (v === true ? 'Yes' : v === false ? 'No' : '— (older record)')
  const labelFor = (name: string) => cfg.fields.find((f) => f.name === name)?.label ?? name
  const rows: [string, React.ReactNode][] = [
    ...(kind === 'registrations'
      ? ([
          ['Team', record.team_name ?? '—'],
          ['Team size', String(record.team_size ?? 1)],
          ['Per-delegate rate', feeFor(record).fee_tier || '—'],
          ['Other members', record.members?.length ? (
            <ol className="list-decimal space-y-2 pl-4">
              {record.members.map((m, i) => (
                <li key={i}>
                  {m.full_name} <span className="text-mist/50">({levelLabel(m.level)})</span>
                  {(m.email || m.phone) && (
                    <span className="block text-xs text-mist/70">
                      {m.email && <a className="text-accent hover:underline" href={`mailto:${m.email}`}>{m.email}</a>}
                      {m.email && m.phone && ' · '}
                      {m.phone && <a className="hover:underline" href={`tel:${m.phone.replace(/[^\d+]/g, '')}`}>{m.phone}</a>}
                    </span>
                  )}
                </li>
              ))}
            </ol>
          ) : '—'],
        ] as [string, React.ReactNode][])
      : []),
    ['Email', <a className="text-accent underline-offset-2 hover:underline" href={`mailto:${record.email}`}>{record.email}</a>],
    ['Phone', <a className="hover:underline" href={`tel:${record.phone}`}>{record.phone}</a>],
    ['Institution', record.institution],
    ...(record.modules ? [['Modules', record.modules.map(moduleName).join(', ')] as [string, React.ReactNode]] : []),
    ...(record.motivation ? [['Motivation', <span className="whitespace-pre-wrap">{record.motivation}</span>] as [string, React.ReactNode]] : []),
    ...Object.entries(record.extra ?? {}).map(([k, v]) => [labelFor(k), typeof v === 'boolean' ? (v ? 'Yes' : 'No') : k === 'captain_level' ? levelLabel(String(v)) : v] as [string, React.ReactNode]),
    ['Accepted rules', yn(record.agree_rules)],
    ['Accepted privacy notice', yn(record.agree_terms)],
    ['Guardian consent (under 18)', yn(record.guardian_consent)],
    ...(record.anonymised_at ? [['Anonymised', new Date(record.anonymised_at).toLocaleString()] as [string, React.ReactNode]] : []),
    ['Submitted', new Date(record.created_at).toLocaleString()],
    ['Last updated', new Date(record.updated_at).toLocaleString()],
    ['Device', <span className="text-xs text-mist/60">{record.user_agent ?? '—'}</span>],
  ]

  return (
    <>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-40 bg-void/70 backdrop-blur-sm" onClick={onClose} />
      <motion.aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ type: 'spring', damping: 30, stiffness: 260 }}
        className="fixed inset-y-0 right-0 z-50 flex w-full max-w-lg flex-col border-l border-bone/10 bg-charcoal"
      >
        <div className="flex items-start justify-between gap-4 border-b border-bone/10 p-6">
          <div>
            <p className="font-mono text-xs text-accent">{record.code}</p>
            <h2 id="drawer-title" className="mt-1 font-display text-2xl font-semibold">{record.full_name}</h2>
          </div>
          <button ref={closeBtn} onClick={onClose} aria-label="Close details" className="grid h-9 w-9 place-items-center rounded-full border border-bone/15 hover:border-accent">✕</button>
        </div>
        <div className="flex-1 overflow-y-auto p-6">
          <dl className="space-y-4">
            {rows.map(([k, v]) => (
              <div key={k} className="grid grid-cols-[8rem_1fr] gap-3 text-sm">
                <dt className="text-mist/50">{k}</dt>
                <dd className="break-words">{v}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-8 rounded-2xl border border-bone/10 bg-void/40 p-5">
            <h3 className="text-sm font-semibold">Manage</h3>
            <label htmlFor="status" className="mt-4 mb-1.5 block text-xs text-mist/60">Status</label>
            <select id="status" className="field-input !py-2.5 capitalize" value={status} onChange={(e) => setStatus(e.target.value)}>
              {cfg.statuses.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <label htmlFor="notes" className="mt-4 mb-1.5 block text-xs text-mist/60">Internal notes (admins only)</label>
            <textarea id="notes" rows={3} maxLength={2000} className="field-input" value={notes} onChange={(e) => setNotes(e.target.value)} />
            <div className="mt-4 flex items-center gap-3">
              <button className="btn-accent !py-2.5 disabled:opacity-60" disabled={saving} onClick={save}>{saving ? 'Saving…' : 'Save changes'}</button>
              {msg && <p role="status" className={`text-sm ${msg.ok ? 'text-accent' : 'text-[#f2a65a]'}`}>{msg.text}</p>}
            </div>
            {!record.anonymised_at && (
              <button className="mt-5 text-xs text-[#f2a65a] underline-offset-2 hover:underline disabled:opacity-50" disabled={saving} onClick={anonymiseOne}>
                Anonymise this record (data-deletion request)
              </button>
            )}
          </div>

          {history.length > 0 && (
            <div className="mt-6">
              <h3 className="text-sm font-semibold">Status history</h3>
              <ol className="mt-3 space-y-2 text-xs text-mist/70">
                {history.map((h, i) => (
                  <li key={i}>{new Date(h.changed_at).toLocaleString()} — <span className="capitalize">{h.old_status}</span> → <span className="capitalize text-bone">{h.new_status}</span></li>
                ))}
              </ol>
            </div>
          )}
        </div>
      </motion.aside>
    </>
  )
}
