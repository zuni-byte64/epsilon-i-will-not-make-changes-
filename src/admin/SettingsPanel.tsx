import { useEffect, useState } from 'react'
import { anonymise, fetchWindows, saveWindow, type FormWindow } from './api'

// <input type="datetime-local"> works in the admin's local time zone.
const toLocal = (iso: string | null) => {
  if (!iso) return ''
  const d = new Date(iso)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
const fromLocal = (v: string) => (v ? new Date(v).toISOString() : null)

function WindowCard({ w, onSaved }: { w: FormWindow; onSaved: () => void }) {
  const [open, setOpen] = useState(w.is_open)
  const [opensAt, setOpensAt] = useState(toLocal(w.opens_at))
  const [closesAt, setClosesAt] = useState(toLocal(w.closes_at))
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const now = Date.now()
  const live = open && (!w.opens_at || new Date(w.opens_at).getTime() <= now) && (!w.closes_at || new Date(w.closes_at).getTime() > now)
  const label = w.form === 'registration' ? 'Team registration' : 'Ambassador applications'

  async function save() {
    setBusy(true)
    setMsg(null)
    try {
      await saveWindow({ form: w.form, is_open: open, opens_at: fromLocal(opensAt), closes_at: fromLocal(closesAt) })
      setMsg({ ok: true, text: 'Saved. The database now enforces this.' })
      onSaved()
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-2xl border border-bone/10 bg-charcoal p-5" data-testid={`window-${w.form}`}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold">{label}</h3>
        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${live ? 'bg-accent/15 text-accent' : 'bg-steel/60 text-mist'}`}>{live ? 'Open now' : 'Closed now'}</span>
      </div>
      <label className="mt-4 flex items-center gap-3 text-sm">
        <input type="checkbox" checked={open} onChange={(e) => setOpen(e.target.checked)} className="h-5 w-5 accent-[#9b1b3a]" />
        Accepting submissions (master switch)
      </label>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="text-xs text-mist/60">
          Opens at (optional)
          <input type="datetime-local" className="field-input mt-1 !py-2" value={opensAt} onChange={(e) => setOpensAt(e.target.value)} />
        </label>
        <label className="text-xs text-mist/60">
          Deadline (optional)
          <input type="datetime-local" aria-label={`${label} deadline`} className="field-input mt-1 !py-2" value={closesAt} onChange={(e) => setClosesAt(e.target.value)} />
        </label>
      </div>
      <p className="mt-2 text-[0.7rem] text-mist/50">Times are in your computer’s time zone ({Intl.DateTimeFormat().resolvedOptions().timeZone}).</p>
      <div className="mt-4 flex items-center gap-3">
        <button className="btn-accent !py-2 !text-xs disabled:opacity-60" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save window'}</button>
        {msg && <p role="status" className={`text-xs ${msg.ok ? 'text-accent' : 'text-[#f2a65a]'}`}>{msg.text}</p>}
      </div>
    </div>
  )
}

function RetentionCard({ onDone }: { onDone: () => void }) {
  const [form, setForm] = useState<'registration' | 'ambassador'>('registration')
  const [before, setBefore] = useState('')
  const [confirm, setConfirm] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  async function run() {
    setBusy(true)
    setMsg(null)
    try {
      const n = await anonymise(form, { before: new Date(before + 'T00:00:00').toISOString() })
      setMsg({ ok: true, text: `${n} record(s) anonymised.` })
      setConfirm('')
      onDone()
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message })
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="rounded-2xl border border-bone/10 bg-charcoal p-5">
      <h3 className="text-sm font-semibold">Data retention</h3>
      <p className="mt-1 text-xs text-mist/60">
        Permanently removes names, contact details and team members from records submitted before a date. Records stay (with their ID and status) for statistics.
        This cannot be undone — export a CSV first if you need one.
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <select className="field-input !py-2 !text-sm" value={form} onChange={(e) => setForm(e.target.value as typeof form)} aria-label="Which data">
          <option value="registration">Team registrations</option>
          <option value="ambassador">Ambassador applications</option>
        </select>
        <input type="date" className="field-input !py-2" value={before} onChange={(e) => setBefore(e.target.value)} aria-label="Submitted before" />
        <input className="field-input !py-2" placeholder="Type ANONYMISE" value={confirm} onChange={(e) => setConfirm(e.target.value)} aria-label="Confirmation" />
      </div>
      <div className="mt-4 flex items-center gap-3">
        <button className="btn-ghost !py-2 !text-xs disabled:opacity-40" disabled={busy || !before || confirm !== 'ANONYMISE'} onClick={run}>
          {busy ? 'Working…' : 'Anonymise records'}
        </button>
        {msg && <p role="status" className={`text-xs ${msg.ok ? 'text-accent' : 'text-[#f2a65a]'}`}>{msg.text}</p>}
      </div>
    </div>
  )
}

export default function SettingsPanel({ onChanged }: { onChanged: () => void }) {
  const [windows, setWindows] = useState<FormWindow[] | null>(null)
  const [error, setError] = useState('')
  const load = () => fetchWindows().then(setWindows).catch((e) => setError((e as Error).message))
  useEffect(() => void load(), [])
  return (
    <section aria-label="Settings" className="mt-10">
      <h2 className="label-mono text-[0.6rem] text-mist/60">Registration window &amp; data</h2>
      {error && <p role="alert" className="mt-3 text-sm text-[#f2a65a]">{error}</p>}
      <div className="mt-3 grid gap-4 lg:grid-cols-3">
        {windows?.map((w) => <WindowCard key={w.form + w.updated_at} w={w} onSaved={load} />)}
        <RetentionCard onDone={onChanged} />
      </div>
    </section>
  )
}
