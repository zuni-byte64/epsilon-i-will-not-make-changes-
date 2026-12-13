import Reveal from '../components/Reveal'
import SectionHeading from '../components/SectionHeading'
import ModuleGlyph from '../components/ModuleGlyph'
import { LEADERSHIP, SUPERVISORS, type TeamMember } from '../config/team'
import { MODULES } from '../config/modules'

const base = import.meta.env.BASE_URL
const initials = (name: string) => name.split(/\s+/).filter(Boolean).map((p) => p[0]).slice(0, 2).join('').toUpperCase()

const TBS = 'To be selected'

function Photo({ m }: { m: TeamMember }) {
  if (!m.name) {
    return (
      <div className="relative grid h-full w-full place-items-center overflow-hidden bg-[radial-gradient(circle_at_50%_35%,rgba(155,27,58,0.22),transparent_65%)]" aria-hidden>
        <span className="absolute h-[70%] w-[70%] rounded-full border border-dashed border-bone/15 [animation:spin-slow_60s_linear_infinite] group-hover:border-accent/40" />
        <span className="relative font-display text-5xl font-semibold text-bone/30 transition-colors group-hover:text-accent/70">?</span>
      </div>
    )
  }
  if (m.photo) {
    return <img src={base + m.photo.replace(/^\//, '')} alt={`Photo of ${m.name}`} loading="lazy" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />
  }
  return (
    <div className="relative grid h-full w-full place-items-center overflow-hidden bg-[radial-gradient(circle_at_50%_35%,rgba(155,27,58,0.35),transparent_65%)]" aria-label={`Photo of ${m.name} coming soon`} role="img">
      <span aria-hidden className="absolute h-[70%] w-[70%] rounded-full border border-dashed border-accent/30 [animation:spin-slow_40s_linear_infinite] group-hover:border-accent/60" />
      <span aria-hidden className="absolute h-[48%] w-[48%] rounded-full border border-burgundy/60" />
      <span aria-hidden className="relative font-display text-4xl font-semibold tracking-tight text-bone/85 transition-colors group-hover:text-accent">{initials(m.name)}</span>
    </div>
  )
}

function Card({ m, i, className = '' }: { m: TeamMember; i: number; className?: string }) {
  const mod = m.module ? MODULES.find((x) => x.slug === m.module) : undefined
  return (
    <li data-reveal={i % 4} className={className}>
      <article className="panel group flex h-full flex-col overflow-hidden rounded-3xl transition-all duration-500 hover:-translate-y-1.5 hover:border-accent/50 hover:shadow-[0_20px_60px_-25px_rgba(217,71,106,0.55)]" data-testid="team-card">
        <div className="aspect-[4/5] w-full overflow-hidden border-b border-bone/10">
          <Photo m={m} />
        </div>
        <div className="flex min-h-[8.5rem] flex-1 flex-col p-5">
          <h3 className={`font-display text-lg font-semibold leading-tight ${m.name ? '' : 'text-mist/70'}`} data-testid={m.name ? undefined : 'team-tbs'}>{m.name || TBS}</h3>
          <p className="label-mono mt-2 text-[0.58rem] text-accent">{m.role}</p>
          {mod && (
            <p className="mt-auto flex items-center gap-2 pt-4 text-sm text-mist/80" data-testid="team-module">
              <ModuleGlyph glyph={mod.glyph} className="h-6 w-6 shrink-0 text-mist/60 transition-colors group-hover:text-accent" />
              {mod.name}
            </p>
          )}
        </div>
      </article>
    </li>
  )
}

// 4 per row on desktop, 2 on tablet, 1 on phones. An incomplete last row is centred.
function centred(i: number, n: number) {
  const md = n % 2 === 1 && i === n - 1 ? 'md:col-start-2' : ''
  const lastRow = n % 4
  const START: Record<number, string> = { 1: 'lg:col-start-4', 2: 'lg:col-start-3', 3: 'lg:col-start-2' }
  const lg = lastRow !== 0 && i === n - lastRow ? START[lastRow] : ''
  return `md:col-span-2 ${md} ${lg} lg:col-span-2`
}

export default function Team() {
  return (
    <Reveal as="section" id="team" className="relative px-5 pb-24 pt-28 md:px-8 md:pb-32 md:pt-40">
      <div className="mx-auto max-w-7xl">
        <SectionHeading
          index="05"
          kicker="Our team"
          title={<>The observers behind <span className="text-accent">Epsilon VII.</span></>}
          intro="Meet the STEM Society leadership and the supervisors who run each of the Epsilon VII modules."
        />

        <h2 data-reveal className="label-mono mb-6 border-t border-bone/10 pt-6 text-[0.65rem] text-accent">STEM Society leadership</h2>
        <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-8" data-testid="leadership">
          {LEADERSHIP.map((m, i) => <Card key={m.name} m={m} i={i} className={centred(i, LEADERSHIP.length)} />)}
        </ul>

        <h2 data-reveal className="label-mono mb-6 mt-16 border-t border-bone/10 pt-6 text-[0.65rem] text-accent">Module supervisors</h2>
        <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-8" data-testid="supervisors">
          {SUPERVISORS.map((m, i) => <Card key={m.module ?? i} m={m} i={i} className={centred(i, SUPERVISORS.length)} />)}
        </ul>
      </div>
    </Reveal>
  )
}
