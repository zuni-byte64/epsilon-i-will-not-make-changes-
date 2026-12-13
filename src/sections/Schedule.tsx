import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import Reveal from '../components/Reveal'
import SectionHeading from '../components/SectionHeading'
import { SCHEDULE } from '../config/schedule'
import { sound } from '../lib/sound'

export default function Schedule() {
  const [active, setActive] = useState(0)
  const day = SCHEDULE[active]

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    const next = (active + (e.key === 'ArrowRight' ? 1 : SCHEDULE.length - 1)) % SCHEDULE.length
    setActive(next)
    document.getElementById(`day-tab-${next}`)?.focus()
  }

  return (
    <Reveal as="section" id="schedule" className="relative px-5 pb-24 pt-28 md:px-8 md:pb-36 md:pt-40">
      <div className="mx-auto max-w-7xl">
        <SectionHeading
          index="03"
          kicker="Event schedule"
          title={<>Three days. <span className="text-accent">Three states</span> of matter.</>}
          intro="The full programme will be published here. Dates are confirmed; session times are coming soon."
        />

        <div role="tablist" aria-label="Event days" className="grid grid-cols-3 gap-2 sm:gap-4" onKeyDown={onKey} data-reveal>
          {SCHEDULE.map((d, i) => (
            <button
              key={d.day}
              id={`day-tab-${i}`}
              role="tab"
              aria-selected={i === active}
              aria-controls={`day-panel-${i}`}
              tabIndex={i === active ? 0 : -1}
              onClick={() => {
                setActive(i)
                sound.play('click')
              }}
              className={`relative overflow-hidden rounded-2xl border p-4 text-left transition-colors sm:p-6 ${
                i === active ? 'border-accent/60 bg-accent/[0.06]' : 'border-bone/10 hover:border-bone/30'
              }`}
            >
              <span className="label-mono block text-[0.55rem] text-mist/60">Day {d.day}</span>
              <span className="mt-2 block font-display text-lg font-semibold sm:text-2xl">{d.codename}</span>
              <span className="mt-1 block text-xs text-mist/70 sm:text-sm">
                <span className="hidden sm:inline">{d.weekday}, </span>{d.date}
              </span>
              {i === active && <motion.span layoutId="day-bar" className="absolute inset-x-0 bottom-0 h-0.5 bg-accent" />}
            </button>
          ))}
        </div>

        <div className="mt-6">
          <AnimatePresence mode="wait">
            <motion.ol
              key={active}
              id={`day-panel-${active}`}
              role="tabpanel"
              aria-labelledby={`day-tab-${active}`}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="panel divide-y divide-bone/10 rounded-3xl"
            >
              {day.items.map((it, i) => (
                <li key={i} className="grid gap-2 p-5 sm:grid-cols-12 sm:items-center sm:gap-6 sm:p-7">
                  <span className="font-mono text-sm text-accent sm:col-span-2">{it.time}</span>
                  <span className="font-display text-lg font-medium sm:col-span-5">{it.title}</span>
                  <span className="text-sm text-mist/60 sm:col-span-5">{it.detail}</span>
                </li>
              ))}
            </motion.ol>
          </AnimatePresence>
        </div>
      </div>
    </Reveal>
  )
}
