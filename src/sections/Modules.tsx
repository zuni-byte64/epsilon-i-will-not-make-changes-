import { useRef } from 'react'
import { Link } from 'react-router-dom'
import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion'
import Reveal from '../components/Reveal'
import SectionHeading from '../components/SectionHeading'
import ModuleGlyph from '../components/ModuleGlyph'
import { MODULES, type EpsilonModule } from '../config/modules'
import { sceneBus } from '../three/bus'
import { sound } from '../lib/sound'

/**
 * Equal-size cards on a symmetric grid: 3 per row on desktop, 2 on tablet,
 * 1 on phones. The 7th card is centred under the others (`col-start`).
 */
const SLOT: Record<number, string> = { 6: 'md:col-start-2 lg:col-start-3' }

function ModuleCard({ m, i }: { m: EpsilonModule; i: number }) {
  const ref = useRef<HTMLAnchorElement>(null)
  const mx = useMotionValue(0.5)
  const my = useMotionValue(0.5)
  const rx = useSpring(useTransform(my, [0, 1], [7, -7]), { stiffness: 150, damping: 18 })
  const ry = useSpring(useTransform(mx, [0, 1], [-9, 9]), { stiffness: 150, damping: 18 })
  const glowX = useTransform(mx, (v) => `${v * 100}%`)
  const glowY = useTransform(my, (v) => `${v * 100}%`)
  const glow = useTransform([glowX, glowY], ([x, y]) => `radial-gradient(420px circle at ${x} ${y}, rgba(217,71,106,0.16), transparent 45%)`)

  return (
    <div data-reveal={i % 3} data-testid="module-card" className={`[perspective:1000px] md:col-span-2 ${SLOT[i] ?? ''}`}>
      <motion.div style={{ rotateX: rx, rotateY: ry }} className="h-full [transform-style:preserve-3d]">
        <Link
          ref={ref}
          to={`/modules/${m.slug}`}
          data-cursor="SELECT"
          aria-label={`${m.name} — ${m.discipline}. Open module page`}
          onPointerMove={(e) => {
            const r = ref.current!.getBoundingClientRect()
            mx.set((e.clientX - r.left) / r.width)
            my.set((e.clientY - r.top) / r.height)
          }}
          onPointerEnter={() => {
            sceneBus.focus = i
            sound.play('hover')
          }}
          onPointerLeave={() => {
            sceneBus.focus = -1
            mx.set(0.5)
            my.set(0.5)
          }}
          onFocus={() => (sceneBus.focus = i)}
          onBlur={() => (sceneBus.focus = -1)}
          className="panel group relative flex h-full flex-col overflow-hidden rounded-3xl p-7 transition-colors duration-500 hover:border-accent/40"
        >
          <motion.span
            aria-hidden
            className="pointer-events-none absolute -inset-px rounded-3xl opacity-0 transition-opacity duration-500 group-hover:opacity-100"
            style={{ background: glow }}
          />
          <div className="flex h-6 shrink-0 items-center justify-between">
            <span className="label-mono text-[0.6rem] text-mist/50">Module {m.index}</span>
            {m.isNew && <span className="label-mono rounded-full bg-crimson px-2.5 py-1 text-[0.55rem] font-medium text-bone">New</span>}
          </div>
          <ModuleGlyph
            glyph={m.glyph}
            className="mt-8 h-16 w-16 shrink-0 text-mist/70 transition-all duration-700 [transform:translateZ(40px)] group-hover:rotate-[20deg] group-hover:text-accent"
          />
          {/* Fixed slots: every card reserves the same space for each line, so long names or
              descriptions can never shift the content or change the card's size. */}
          <div className="mt-8 flex flex-1 flex-col [transform:translateZ(30px)]">
            <p className="label-mono truncate text-[0.6rem] text-ember" data-testid="module-discipline">{m.discipline}</p>
            <h3 className="mt-2 line-clamp-2 min-h-[2.5em] font-display text-2xl font-semibold leading-tight md:text-[1.7rem]" data-testid="module-title">{m.name}</h3>
            <p className="mt-3 min-h-[2.75em] text-sm italic leading-snug text-mist/70">{m.tagline}</p>
            <p className="mt-4 min-h-[8.125em] text-sm leading-relaxed text-mist/75" title={m.description}>{m.description}</p>
            <span className="label-mono mt-auto inline-flex items-center gap-2 pt-6 text-[0.6rem] text-bone/60 transition-colors group-hover:text-accent">
              Enter this universe <span aria-hidden className="transition-transform group-hover:translate-x-1">→</span>
            </span>
          </div>
        </Link>
      </motion.div>
    </div>
  )
}

export default function Modules() {
  return (
    <Reveal as="section" id="modules" className="relative px-5 pb-24 pt-28 md:px-8 md:pb-36 md:pt-40">
      <div className="mx-auto max-w-7xl">
        <SectionHeading
          index="02"
          kicker="The modules"
          title={<>Seven universes. <span className="text-outline">Pick your timeline.</span></>}
          intro="Each module is a different branch of the multiverse, with its own laws, puzzles and kind of genius. Your team can enter one or all seven. Hover to disturb the field; open one to learn more."
        />
        <div className="grid auto-rows-fr grid-cols-1 gap-5 md:grid-cols-4 lg:grid-cols-6">
          {MODULES.map((m, i) => (
            <ModuleCard key={m.slug} m={m} i={i} />
          ))}
        </div>
      </div>
    </Reveal>
  )
}
