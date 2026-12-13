import { MODULES } from '../config/modules'
import type { Stats } from './api'

export default function StatsPanel({ stats }: { stats: Stats | null }) {
  if (!stats) return <div className="h-40 animate-pulse rounded-2xl bg-charcoal" aria-label="Loading statistics" />
  const maxModule = Math.max(1, ...Object.values(stats.by_module))
  const maxDay = Math.max(1, ...stats.by_day.map((d) => d.n))
  const cards = [
    { label: 'Teams registered', value: stats.total },
    { label: 'Participants', value: stats.participants ?? 0 },
    { label: 'Today', value: stats.today },
    { label: 'Confirmed', value: stats.by_status.confirmed ?? 0 },
    { label: 'Pending', value: stats.by_status.pending ?? 0 },
    { label: 'Ambassador applications', value: stats.ambassadors.total },
  ]
  return (
    <section aria-label="Statistics" className="grid gap-4 lg:grid-cols-12">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 lg:col-span-12">
        {cards.map((c) => (
          <div key={c.label} className="rounded-2xl border border-bone/10 bg-charcoal p-4">
            <p className="text-xs text-mist/60">{c.label}</p>
            <p className="mt-2 font-display text-3xl font-semibold tabular-nums">{c.value}</p>
          </div>
        ))}
      </div>
      <div className="rounded-2xl border border-bone/10 bg-charcoal p-5 lg:col-span-7">
        <h2 className="text-sm font-semibold">Registrations by module</h2>
        <p className="text-xs text-mist/50">A team can enter up to all seven modules.</p>
        <ul className="mt-4 space-y-2.5">
          {MODULES.map((m) => {
            const n = stats.by_module[m.slug] ?? 0
            return (
              <li key={m.slug} className="grid grid-cols-[9.5rem_1fr_2.5rem] items-center gap-3 text-xs">
                <span className="truncate text-mist/80">{m.name}</span>
                <span className="h-2 overflow-hidden rounded-full bg-graphite">
                  <span className="block h-full rounded-full bg-accent" style={{ width: `${(n / maxModule) * 100}%` }} />
                </span>
                <span className="text-right font-mono tabular-nums">{n}</span>
              </li>
            )
          })}
        </ul>
      </div>
      <div className="rounded-2xl border border-bone/10 bg-charcoal p-5 lg:col-span-5">
        <h2 className="text-sm font-semibold">Last 14 days</h2>
        <div className="mt-4 flex h-32 items-end gap-1" role="img" aria-label={`Daily registrations for the last 14 days: ${stats.by_day.map((d) => d.n).join(', ')}`}>
          {stats.by_day.map((d) => (
            <div key={d.day} className="group relative flex-1" title={`${d.day}: ${d.n}`}>
              <div className="rounded-t bg-burgundy transition-colors group-hover:bg-accent" style={{ height: `${Math.max(3, (d.n / maxDay) * 128)}px` }} />
            </div>
          ))}
        </div>
        <div className="mt-2 flex justify-between text-[0.6rem] text-mist/50">
          <span>{stats.by_day[0]?.day}</span>
          <span>{stats.by_day.at(-1)?.day}</span>
        </div>
        <ul className="mt-4 flex flex-wrap gap-2 text-xs">
          {Object.entries(stats.by_status).map(([k, v]) => (
            <li key={k} className="rounded-full border border-bone/10 px-2.5 py-1 capitalize text-mist/80">{k}: <span className="font-mono">{v}</span></li>
          ))}
        </ul>
      </div>
    </section>
  )
}
