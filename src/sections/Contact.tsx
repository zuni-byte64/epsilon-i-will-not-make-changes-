import { Link } from 'react-router-dom'
import Reveal from '../components/Reveal'
import SectionHeading from '../components/SectionHeading'
import { InstagramIcon } from '../components/Footer'
import { EVENT, REPRESENTATIVES, SOCIALS, isPlaceholder } from '../config/event'

const tel = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`

export default function Contact() {
  const { email, hours } = EVENT.contact
  const rows = [
    { label: 'Email', value: email, href: isPlaceholder(email) ? undefined : `mailto:${email}` },
    { label: 'Venue', value: `${EVENT.venue}, ${EVENT.city}` },
    { label: 'Event dates', value: EVENT.dates.label },
    { label: 'Hours', value: hours },
  ].filter((r) => !isPlaceholder(r.value))
  return (
    <Reveal as="section" id="contact" className="relative px-5 pb-24 pt-28 md:px-8 md:pb-32 md:pt-40">
      <div className="mx-auto max-w-7xl">
        <SectionHeading index="08" kicker="Contact" title={<>Get in <span className="text-accent">touch.</span></>} intro="Questions about modules, registration or the ambassador programme? Reach the Epsilon team here." />

        <dl className="grid border-t border-bone/10 md:grid-cols-2">
          {rows.map((r, i) => (
            <div key={r.label} data-reveal={i} className="border-b border-bone/10 py-7 md:odd:pr-8 md:even:border-l md:even:pl-8">
              <dt className="label-mono text-[0.6rem] text-mist/50">{r.label}</dt>
              <dd className="mt-3 break-words font-display text-xl font-medium sm:text-2xl">
                {r.href ? <a href={r.href} className="transition-colors hover:text-accent">{r.value}</a> : r.value}
              </dd>
            </div>
          ))}
        </dl>

        <div className="mt-14" data-testid="representatives">
          <h2 data-reveal className="label-mono text-[0.62rem] text-accent">Leadership contacts</h2>
          <ul className="mt-5 grid gap-4 md:grid-cols-2">
            {REPRESENTATIVES.map((p, i) => (
              <li key={p.name} data-reveal={i}>
                <a
                  href={tel(p.phone)}
                  className="panel group flex h-full items-center justify-between gap-4 rounded-2xl p-6 transition-colors hover:border-accent/50"
                  aria-label={`Call ${p.name}, ${p.role}, on ${p.phone}`}
                >
                  <span>
                    <span className="block font-display text-xl font-semibold">{p.name}</span>
                    <span className="label-mono mt-1 block text-[0.58rem] text-mist/60">{p.role}</span>
                    <span className="mt-3 block text-lg text-bone/90 transition-colors group-hover:text-accent">{p.phone}</span>
                  </span>
                  <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-bone/20 transition-all group-hover:border-accent group-hover:bg-crimson">
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" /></svg>
                  </span>
                </a>
              </li>
            ))}
          </ul>
          <p data-reveal className="mt-4 text-sm text-mist/70">For registration-related queries, please contact the representatives listed above.</p>
        </div>

        <div className="mt-14">
          <h2 data-reveal className="label-mono text-[0.62rem] text-accent">Follow us on Instagram</h2>
          <ul className="mt-5 grid gap-4 md:grid-cols-2">
            {SOCIALS.map((s, i) => (
              <li key={s.handle} data-reveal={i}>
                <a href={s.url} target="_blank" rel="noopener noreferrer" className="panel group flex items-center gap-4 rounded-2xl p-6 transition-colors hover:border-accent/50">
                  <InstagramIcon className="h-7 w-7 text-accent" />
                  <span>
                    <span className="block font-display text-lg font-semibold transition-colors group-hover:text-accent">{s.handle}</span>
                    <span className="label-mono block text-[0.58rem] text-mist/60">{s.label} on Instagram</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </div>

        <p data-reveal className="mt-10 text-sm text-mist/60">
          Read our <Link to="/privacy" className="text-accent underline underline-offset-2">privacy notice</Link> and the <Link to="/rules" className="text-accent underline underline-offset-2">competition rules</Link>.
        </p>
      </div>
    </Reveal>
  )
}
