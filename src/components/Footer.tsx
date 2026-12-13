import { Link } from 'react-router-dom'
import BrandMark from './BrandMark'
import { EVENT, SOCIALS, isPlaceholder } from '../config/event'

export function InstagramIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className} fill="none" stroke="currentColor" strokeWidth="1.8">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4.2" />
      <circle cx="17.4" cy="6.6" r="1.1" fill="currentColor" stroke="none" />
    </svg>
  )
}

const LINKS = [
  { to: '/register', label: 'Register' },
  { to: '/modules', label: 'Modules' },
  { to: '/team', label: 'Our Team' },
  { to: '/faq', label: 'FAQ' },
  { to: '/previous-editions', label: 'Previous Editions' },
  { to: '/contact', label: 'Contact' },
  { to: '/privacy', label: 'Privacy' },
  { to: '/rules', label: 'Rules' },
]

export default function Footer() {
  const email = EVENT.contact.email
  return (
    <footer className="relative border-t border-bone/10 bg-void/80 px-5 pt-14 backdrop-blur md:px-8" data-testid="site-footer">
      <div className="mx-auto grid max-w-7xl gap-10 pb-12 md:grid-cols-12">
        <div className="md:col-span-5">
          <Link to="/" aria-label="Epsilon VII home" className="text-3xl"><BrandMark subtitle /></Link>
          <p className="mt-5 max-w-sm text-sm text-mist/70">
            {EVENT.dates.label} · {EVENT.venue}, {EVENT.city}
          </p>
          {!isPlaceholder(email) && (
            <a href={`mailto:${email}`} className="mt-2 inline-block text-sm text-accent underline-offset-2 hover:underline">{email}</a>
          )}
        </div>
        <nav aria-label="Footer" className="md:col-span-3">
          <ul className="grid grid-cols-2 gap-x-6 gap-y-2.5 text-sm">
            {LINKS.map((l) => (
              <li key={l.to}><Link to={l.to} className="text-mist/75 transition-colors hover:text-accent">{l.label}</Link></li>
            ))}
          </ul>
        </nav>
        <div className="md:col-span-4">
          <p className="label-mono text-[0.58rem] text-mist/50">Follow us</p>
          <ul className="mt-3 space-y-2.5">
            {SOCIALS.map((s) => (
              <li key={s.handle}>
                <a href={s.url} target="_blank" rel="noopener noreferrer" className="group inline-flex items-center gap-3 text-sm">
                  <InstagramIcon className="h-5 w-5 text-accent" />
                  <span className="text-bone transition-colors group-hover:text-accent">{s.handle}</span>
                  <span className="text-mist/50">· {s.label}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="mx-auto max-w-7xl border-t border-bone/10 py-6 text-center text-xs text-mist/60" data-testid="copyright">
        All Rights Reserved © STEM Society 2026/2027 | Developed by Zunaira Uzair
      </div>
    </footer>
  )
}
