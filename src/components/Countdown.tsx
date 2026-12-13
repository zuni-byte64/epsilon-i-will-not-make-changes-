import { useEffect, useState } from 'react'

function diff(target: number) {
  const ms = Math.max(0, target - Date.now())
  return {
    done: ms === 0,
    d: Math.floor(ms / 86400000),
    h: Math.floor((ms / 3600000) % 24),
    m: Math.floor((ms / 60000) % 60),
    s: Math.floor((ms / 1000) % 60),
  }
}

export default function Countdown({ to }: { to: string }) {
  const target = new Date(to).getTime()
  const [t, setT] = useState(() => diff(target))
  useEffect(() => {
    const id = setInterval(() => setT(diff(target)), 1000)
    return () => clearInterval(id)
  }, [target])
  if (t.done) return <p className="label-mono text-accent">The event is live</p>
  const cells: [number, string][] = [[t.d, 'Days'], [t.h, 'Hrs'], [t.m, 'Min'], [t.s, 'Sec']]
  return (
    <div className="flex gap-2 sm:gap-3" role="timer" aria-label={`${t.d} days, ${t.h} hours, ${t.m} minutes until Epsilon VII`}>
      {cells.map(([v, l]) => (
        <div key={l} className="panel min-w-[3.9rem] rounded-xl px-3 py-2 text-center sm:min-w-[4.6rem]">
          <span className="block font-mono text-xl tabular-nums text-bone sm:text-2xl" aria-hidden>{String(v).padStart(2, '0')}</span>
          <span className="label-mono block text-[0.5rem] text-mist/60" aria-hidden>{l}</span>
        </div>
      ))}
    </div>
  )
}
