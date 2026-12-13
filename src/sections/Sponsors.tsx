import { Link } from 'react-router-dom'
import Reveal from '../components/Reveal'
import SectionHeading from '../components/SectionHeading'
import { isPlaceholder } from '../config/event'
import { SPONSOR_PITCH, SPONSOR_TIERS, type Sponsor, type SponsorTier } from '../config/sponsors'

const BOX: Record<SponsorTier['size'], string> = {
  xl: 'min-h-48 md:min-h-60 text-2xl md:text-3xl',
  lg: 'min-h-36 md:min-h-44 text-xl',
  md: 'min-h-28 md:min-h-32 text-base',
}
const GRID: Record<SponsorTier['size'], string> = {
  xl: 'grid-cols-1',
  lg: 'grid-cols-1 sm:grid-cols-2',
  md: 'grid-cols-2 md:grid-cols-3 lg:grid-cols-4',
}
const base = import.meta.env.BASE_URL

function SponsorCard({ s, size }: { s: Sponsor; size: SponsorTier['size'] }) {
  const placeholder = isPlaceholder(s.name)
  const inner = s.logo ? (
    <img src={base + s.logo.replace(/^\//, '')} alt={s.name} loading="lazy" className="max-h-24 max-w-[80%] object-contain md:max-h-32" />
  ) : (
    <span className={`font-display font-semibold tracking-tight ${placeholder ? 'text-mist/40' : ''}`}>{s.name}</span>
  )
  const cls = `group relative grid place-items-center overflow-hidden rounded-2xl border p-6 text-center transition-all duration-500 ${BOX[size]} ${
    placeholder ? 'border-dashed border-bone/15 bg-void/30' : 'border-bone/10 bg-charcoal/70 hover:border-accent/60'
  }`
  const glow = <span aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(217,71,106,0.16),transparent_60%)] opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
  return s.url && !placeholder ? (
    <a href={s.url} target="_blank" rel="noopener noreferrer" className={cls} data-cursor="VISIT">{glow}{inner}</a>
  ) : (
    <div className={cls}>{glow}{inner}</div>
  )
}

export default function Sponsors() {
  return (
    <Reveal as="section" id="sponsors" className="relative px-5 pb-24 pt-28 md:px-8 md:pb-32 md:pt-40">
      <div className="mx-auto max-w-7xl">
        <SectionHeading
          index="06"
          kicker="Sponsors"
          title={<>The forces behind the <span className="text-accent">multiverse.</span></>}
          intro="Epsilon VII is made possible by organisations who believe in the next generation of scientists and engineers."
        />
        <div className="space-y-14">
          {SPONSOR_TIERS.filter((t) => t.sponsors.length > 0).map((t, i) => (
            <div key={t.tier} data-reveal={i % 3}>
              <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2 border-t border-bone/10 pt-5">
                <h2 className="label-mono text-[0.65rem] text-accent">{t.tier}</h2>
                {t.note && <p className="text-xs text-mist/50">{t.note}</p>}
              </div>
              <div className={`grid gap-4 ${GRID[t.size]}`}>
                {t.sponsors.map((s, j) => <SponsorCard key={`${t.tier}-${j}`} s={s} size={t.size} />)}
              </div>
            </div>
          ))}
        </div>
        <div data-reveal className="mt-16 flex flex-col items-start justify-between gap-6 rounded-3xl border border-accent/25 bg-accent/[0.05] p-8 md:flex-row md:items-center md:p-10">
          <p className="max-w-2xl text-lg text-mist">{SPONSOR_PITCH}</p>
          <Link to="/contact" className="btn-accent shrink-0">Become a sponsor →</Link>
        </div>
      </div>
    </Reveal>
  )
}
