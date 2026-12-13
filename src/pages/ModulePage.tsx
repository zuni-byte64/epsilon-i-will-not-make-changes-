import { Link, useParams } from 'react-router-dom'
import ModuleGlyph from '../components/ModuleGlyph'
import { MODULES } from '../config/modules'
import { usePageTitle } from '../lib/usePageTitle'
import { sceneBus } from '../three/bus'
import NotFound from './NotFound'

export default function ModulePage() {
  const { slug } = useParams()
  const i = MODULES.findIndex((m) => m.slug === slug)
  const m = MODULES[i]
  usePageTitle(m?.name ?? 'Module')
  if (!m) return <NotFound />
  const prev = MODULES[(i + MODULES.length - 1) % MODULES.length]
  const next = MODULES[(i + 1) % MODULES.length]
  sceneBus.focus = i

  return (
    <article className="px-5 pb-24 pt-28 md:px-8 md:pt-40">
      <div className="mx-auto max-w-7xl">
        <Link to="/modules" className="label-mono text-[0.6rem] text-mist/60 hover:text-accent">← All modules</Link>
        <div className="mt-10 grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <p className="label-mono flex items-center gap-3 text-accent">
              <span className="text-mist/50">Module {m.index}</span>
              <span className="h-px w-10 bg-accent/60" />
              {m.discipline}
              {m.isNew && <span className="rounded-full bg-crimson px-2.5 py-1 text-[0.55rem] text-bone">New</span>}
            </p>
            <h1 className="mt-6 font-display text-[clamp(2.6rem,8vw,6.5rem)] font-semibold leading-[0.95] tracking-tight">{m.name}</h1>
            <p className="mt-6 text-xl italic text-mist/80">{m.tagline}</p>
            <p className="mt-8 max-w-2xl text-lg leading-relaxed text-mist/85">{m.description}</p>
            <dl className="mt-10 grid gap-px overflow-hidden rounded-2xl border border-bone/10 bg-bone/10 sm:grid-cols-3">
              {[
                ['Format', '[Format — to be announced]'],
                ['Entry', 'Teams of 4–7'],
                ['Judging', '[Criteria — to be announced]'],
              ].map(([k, v]) => (
                <div key={k} className="bg-charcoal/90 p-5">
                  <dt className="label-mono text-[0.55rem] text-mist/50">{k}</dt>
                  <dd className="mt-2 text-sm">{v}</dd>
                </div>
              ))}
            </dl>
            <Link to={`/register?module=${m.slug}`} className="btn-accent mt-10" data-cursor="ENTER">
              Register Now <span aria-hidden>→</span>
            </Link>
          </div>
          <div className="relative grid place-items-center lg:col-span-5">
            <div aria-hidden className="absolute aspect-square w-[80%] rounded-full border border-dashed border-burgundy/60 [animation:spin-slow_50s_linear_infinite]" />
            <div aria-hidden className="absolute aspect-square w-[60%] rounded-full border border-burgundy/50" />
            <ModuleGlyph glyph={m.glyph} className="relative h-48 w-48 text-accent drop-shadow-[0_0_30px_rgba(217,71,106,0.5)] md:h-64 md:w-64" />
          </div>
        </div>
        <nav aria-label="Other modules" className="mt-20 grid gap-4 border-t border-bone/10 pt-8 sm:grid-cols-2">
          <Link to={`/modules/${prev.slug}`} className="group">
            <span className="label-mono text-[0.55rem] text-mist/50">← Previous</span>
            <span className="mt-1 block font-display text-xl group-hover:text-accent">{prev.name}</span>
          </Link>
          <Link to={`/modules/${next.slug}`} className="group sm:text-right">
            <span className="label-mono text-[0.55rem] text-mist/50">Next →</span>
            <span className="mt-1 block font-display text-xl group-hover:text-accent">{next.name}</span>
          </Link>
        </nav>
      </div>
    </article>
  )
}
