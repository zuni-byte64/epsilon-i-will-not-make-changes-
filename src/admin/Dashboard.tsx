import { useCallback, useEffect, useState } from 'react'
import { AnimatePresence } from 'framer-motion'
import BrandMark from '../components/BrandMark'
import { MODULES, moduleName } from '../config/modules'
import { toCsv, downloadText } from '../lib/csv'
import { csvColumns, EMPTY_FILTERS, fetchAll, fetchPage, fetchStats, flattenForCsv, KINDS, PAGE_SIZE, type Filters, type Kind, type RecordRow, type Stats } from './api'
import StatsPanel from './StatsPanel'
import DetailDrawer from './DetailDrawer'
import SettingsPanel from './SettingsPanel'

export const STATUS_STYLE: Record<string, string> = {
  pending: 'bg-mist/15 text-mist',
  confirmed: 'bg-accent/15 text-accent',
  accepted: 'bg-accent/15 text-accent',
  shortlisted: 'bg-ember/20 text-[#e9925c]',
  waitlisted: 'bg-ember/20 text-[#e9925c]',
  rejected: 'bg-burgundy/40 text-[#ff9aa9]',
  cancelled: 'bg-steel/50 text-mist/70',
}

export default function Dashboard({ email, onSignOut, onAccessLost }: { email: string; onSignOut: () => void; onAccessLost: () => void }) {
  const [kind, setKind] = useState<Kind>('registrations')
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [rows, setRows] = useState<RecordRow[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [stats, setStats] = useState<Stats | null>(null)
  const [selected, setSelected] = useState<RecordRow | null>(null)
  const [exporting, setExporting] = useState(false)

  // Debounce the search box.
  useEffect(() => {
    const t = setTimeout(() => {
      setFilters((f) => ({ ...f, q: search }))
      setPage(0)
    }, 300)
    return () => clearTimeout(t)
  }, [search])

  // A permission error usually means the session lost MFA or admin rights: re-check the gate.
  const reportError = useCallback(
    (e: unknown) => {
      const msg = (e as Error).message ?? String(e)
      setError(msg)
      if (/permission|not authori[sz]ed|jwt|mfa|42501/i.test(msg)) onAccessLost()
    },
    [onAccessLost],
  )

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await fetchPage(kind, filters, page)
      setRows(res.rows)
      setTotal(res.total)
    } catch (e) {
      reportError(e)
    } finally {
      setLoading(false)
    }
  }, [kind, filters, page, reportError])

  const loadStats = useCallback(() => fetchStats().then(setStats).catch(reportError), [reportError])

  useEffect(() => void load(), [load])
  useEffect(() => void loadStats(), [loadStats])

  const setFilter = (patch: Partial<Filters>) => {
    setFilters((f) => ({ ...f, ...patch }))
    setPage(0)
  }

  async function exportCsv() {
    setExporting(true)
    try {
      const all = await fetchAll(kind, filters)
      const csv = toCsv(flattenForCsv(all), csvColumns(kind))
      const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')
      downloadText(`epsilon-${kind}-${stamp}.csv`, csv)
    } catch (e) {
      reportError(e)
    } finally {
      setExporting(false)
    }
  }

  const cfg = KINDS[kind]
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <div className="min-h-dvh bg-void text-bone">
      <header className="sticky top-0 z-30 border-b border-bone/10 bg-void/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 md:px-6">
          <div className="flex items-center gap-3">
            <BrandMark className="text-xl" />
            <span className="label-mono hidden rounded-full border border-accent/40 px-2 py-0.5 text-[0.55rem] text-accent sm:inline">Admin</span>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden text-mist/60 md:inline">{email}</span>
            <button className="btn-ghost !py-2 !text-xs" onClick={onSignOut}>Sign out</button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 md:px-6">
        <StatsPanel stats={stats} />
        <SettingsPanel onChanged={() => { load(); loadStats() }} />

        <div role="tablist" aria-label="Data set" className="mt-10 flex gap-2">
          {(Object.keys(KINDS) as Kind[]).map((k) => (
            <button
              key={k}
              role="tab"
              aria-selected={kind === k}
              onClick={() => {
                setKind(k)
                setFilters({ ...EMPTY_FILTERS })
                setSearch('')
                setPage(0)
              }}
              className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors ${kind === k ? 'bg-bone text-void' : 'border border-bone/15 text-mist hover:border-bone/40'}`}
            >
              {KINDS[k].label}
            </button>
          ))}
        </div>

        <section aria-label="Filters" className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <input
            type="search"
            placeholder="Search team, name, email, phone, institution, ID…"
            aria-label="Search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="field-input !py-2.5 lg:col-span-2"
          />
          <select aria-label="Filter by status" className="field-input !py-2.5" value={filters.status} onChange={(e) => setFilter({ status: e.target.value })}>
            <option value="">All statuses</option>
            {cfg.statuses.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          {kind === 'registrations' ? (
            <select aria-label="Filter by module" className="field-input !py-2.5" value={filters.module} onChange={(e) => setFilter({ module: e.target.value })}>
              <option value="">All modules</option>
              {MODULES.map((m) => <option key={m.slug} value={m.slug}>{m.name}</option>)}
            </select>
          ) : <div className="hidden lg:block" />}
          <div className="flex gap-2 lg:col-span-2">
            <input type="date" aria-label="From date" className="field-input !py-2.5" value={filters.from} onChange={(e) => setFilter({ from: e.target.value })} />
            <input type="date" aria-label="To date" className="field-input !py-2.5" value={filters.to} onChange={(e) => setFilter({ to: e.target.value })} />
          </div>
        </section>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-mist/70" aria-live="polite">
            {loading ? 'Loading…' : `${total} ${total === 1 ? 'record' : 'records'}`}
          </p>
          <div className="flex flex-wrap gap-2">
            <select aria-label="Sort" className="field-input !w-auto !py-2 !text-sm" value={filters.sort} onChange={(e) => setFilter({ sort: e.target.value as Filters['sort'] })}>
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="name">Name A–Z</option>
            </select>
            <button className="btn-ghost !py-2 !text-sm" onClick={() => { setFilters({ ...EMPTY_FILTERS }); setSearch('') }}>Reset</button>
            <button className="btn-ghost !py-2 !text-sm" onClick={() => { load(); loadStats() }}>Refresh</button>
            <button className="btn-accent !py-2 !text-xs disabled:opacity-60" disabled={exporting || total === 0} onClick={exportCsv}>
              {exporting ? 'Exporting…' : `Export CSV (${total})`}
            </button>
          </div>
        </div>

        {error && <p role="alert" className="mt-4 rounded-xl border border-[#e8833a]/40 bg-[#e8833a]/10 px-4 py-3 text-sm text-[#f5c08a]">{error}</p>}

        <div className="mt-4 overflow-x-auto rounded-2xl border border-bone/10">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-charcoal">
              <tr className="label-mono text-[0.55rem] text-mist/60">
                <th className="px-4 py-3 font-medium">ID</th>
                {kind === 'registrations' && <th className="px-4 py-3 font-medium">Team</th>}
                <th className="px-4 py-3 font-medium">{kind === 'registrations' ? 'Team leader' : 'Name'}</th>
                <th className="px-4 py-3 font-medium">Email</th>
                <th className="px-4 py-3 font-medium">Institution</th>
                {kind === 'registrations' && <th className="px-4 py-3 font-medium">Size</th>}
                {kind === 'registrations' && <th className="px-4 py-3 font-medium">Modules</th>}
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Submitted</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-bone/5">
              {!loading && rows.length === 0 && (
                <tr><td colSpan={9} className="px-4 py-12 text-center text-mist/50">No records match these filters.</td></tr>
              )}
              {rows.map((r) => (
                <tr
                  key={r.id}
                  tabIndex={0}
                  onClick={() => setSelected(r)}
                  onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setSelected(r))}
                  className="cursor-pointer transition-colors hover:bg-graphite/60 focus:bg-graphite/60 focus:outline-none"
                >
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-accent">{r.code}</td>
                  {kind === 'registrations' && <td className="px-4 py-3 font-semibold">{r.team_name ?? '—'}</td>}
                  <td className={`px-4 py-3 ${kind === 'registrations' ? '' : 'font-semibold'}`}>{r.anonymised_at ? <em className="text-mist/50">anonymised</em> : r.full_name}</td>
                  <td className="px-4 py-3 text-mist/80">{r.email}</td>
                  <td className="px-4 py-3 text-mist/80">{r.institution}</td>
                  {kind === 'registrations' && <td className="px-4 py-3 text-mist/80">{r.team_size ?? 1}</td>}
                  {kind === 'registrations' && (
                    <td className="px-4 py-3 text-xs text-mist/70">{r.modules?.map(moduleName).join(', ')}</td>
                  )}
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${STATUS_STYLE[r.status] ?? ''}`}>{r.status}</span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-mist/60">{new Date(r.created_at).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <nav aria-label="Pagination" className="mt-4 flex items-center justify-end gap-3 text-sm">
          <button className="btn-ghost !py-2 disabled:opacity-40" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>← Prev</button>
          <span className="text-mist/70">Page {page + 1} of {pages}</span>
          <button className="btn-ghost !py-2 disabled:opacity-40" disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)}>Next →</button>
        </nav>
      </main>

      <AnimatePresence>
        {selected && (
          <DetailDrawer
            kind={kind}
            record={selected}
            onClose={() => setSelected(null)}
            onAnonymised={() => {
              setSelected(null)
              load()
              loadStats()
            }}
            onSaved={(r) => {
              setRows((rs) => rs.map((x) => (x.id === r.id ? r : x)))
              setSelected(r)
              loadStats()
            }}
          />
        )}
      </AnimatePresence>
    </div>
  )
}
