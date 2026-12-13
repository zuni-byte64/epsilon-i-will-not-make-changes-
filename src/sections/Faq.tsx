import { useId, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import Reveal from '../components/Reveal'
import SectionHeading from '../components/SectionHeading'
import { FAQ_CATEGORIES, type Faq } from '../config/faq'
import { sound } from '../lib/sound'

function Item({ f, n, open, onToggle }: { f: Faq; n: number; open: boolean; onToggle: () => void }) {
  const id = useId()
  return (
    <li className={`group/item relative border-b border-bone/10 transition-colors duration-500 ${open ? 'bg-accent/[0.04]' : 'hover:bg-bone/[0.02]'}`} data-testid="faq-item">
      <span aria-hidden className={`absolute left-0 top-0 h-full w-px origin-top bg-accent transition-transform duration-500 ${open ? 'scale-y-100' : 'scale-y-0 group-hover/item:scale-y-50'}`} />
      <h3>
        <button
          type="button"
          id={`${id}-q`}
          aria-expanded={open}
          aria-controls={`${id}-a`}
          data-sound="off"
          onClick={() => {
            sound.play(open ? 'close' : 'open')
            onToggle()
          }}
          className="group flex w-full items-center justify-between gap-6 px-4 py-6 text-left"
        >
          <span className="flex items-baseline gap-4">
            <span className="label-mono w-6 shrink-0 text-[0.6rem] text-mist/45">{String(n).padStart(2, '0')}</span>
            <span className={`font-display text-lg font-semibold leading-snug transition-all duration-300 sm:text-xl ${open ? 'text-accent' : 'group-hover:translate-x-1 group-hover:text-accent'}`}>{f.q}</span>
          </span>
          <span
            aria-hidden
            className={`grid h-9 w-9 shrink-0 place-items-center rounded-full border text-lg transition-all duration-500 ${open ? 'rotate-45 border-accent bg-crimson text-bone' : 'border-bone/20 group-hover:rotate-90 group-hover:border-accent'}`}
          >
            +
          </span>
        </button>
      </h3>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={`${id}-a`}
            role="region"
            aria-labelledby={`${id}-q`}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden"
          >
            <motion.div initial={{ y: -8 }} animate={{ y: 0 }} transition={{ duration: 0.45 }} className="space-y-3 pb-7 pl-14 pr-14 text-mist/80">
              {f.a.split('\n\n').map((p, k) => <p key={k}>{p}</p>)}
              {f.pending && (
                <p className="label-mono inline-block rounded-full border border-[#e8833a]/40 px-3 py-1 text-[0.55rem] text-[#f5c08a]" data-testid="faq-pending">
                  Details to be confirmed by the organisers
                </p>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  )
}

export default function Faq() {
  const [cat, setCat] = useState<string>('all')
  const [open, setOpen] = useState<string | null>(FAQ_CATEGORIES[0].items[0].q)
  const shown = useMemo(() => FAQ_CATEGORIES.filter((c) => cat === 'all' || c.id === cat), [cat])
  let n = 0
  return (
    <Reveal as="section" id="faq" className="relative px-5 pb-24 pt-28 md:px-8 md:pb-32 md:pt-40">
      <div className="mx-auto max-w-5xl">
        <SectionHeading kicker="FAQ" title={<>Questions from the <span className="text-accent">multiverse.</span></>} intro="Everything teams usually ask before registering." />
        <div role="tablist" aria-label="FAQ categories" className="-mx-1 mb-10 flex flex-wrap gap-2" data-reveal data-testid="faq-categories">
          {[{ id: 'all', title: 'All questions' }, ...FAQ_CATEGORIES].map((c) => (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={cat === c.id}
              onClick={() => setCat(c.id)}
              className={`rounded-full border px-4 py-2 text-sm transition-all duration-300 ${cat === c.id ? 'border-accent bg-crimson text-bone shadow-[0_0_24px_-6px_rgba(217,71,106,0.7)]' : 'border-bone/15 text-mist/75 hover:-translate-y-0.5 hover:border-accent/60 hover:text-bone'}`}
            >
              {c.title}
            </button>
          ))}
        </div>
        <div className="space-y-12" data-testid="faq-list">
          <AnimatePresence mode="popLayout" initial={false}>
            {shown.map((c) => (
              <motion.section
                key={c.id}
                layout
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                aria-labelledby={`faq-${c.id}`}
              >
                <h2 id={`faq-${c.id}`} className="label-mono mb-3 text-[0.65rem] text-accent">{c.title}</h2>
                <ul className="border-t border-bone/10">
                  {c.items.map((f) => {
                    n += 1
                    return <Item key={f.q} f={f} n={n} open={open === f.q} onToggle={() => setOpen(open === f.q ? null : f.q)} />
                  })}
                </ul>
              </motion.section>
            ))}
          </AnimatePresence>
        </div>
        <div className="mt-10 flex flex-wrap gap-3">
          <button type="button" className="btn-ghost !py-2 !text-xs" onClick={() => setOpen(null)}>Collapse all</button>
          <Link to="/contact" className="btn-ghost !py-2 !text-xs">Still stuck? Contact us</Link>
        </div>
      </div>
    </Reveal>
  )
}
