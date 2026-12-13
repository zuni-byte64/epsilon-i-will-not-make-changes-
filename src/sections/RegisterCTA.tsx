import { Link } from 'react-router-dom'
import Reveal from '../components/Reveal'
import { EVENT } from '../config/event'

export default function RegisterCTA() {
  return (
    <Reveal as="section" className="relative px-5 py-20 md:px-8">
      <div data-reveal className="relative mx-auto max-w-7xl overflow-hidden rounded-[2rem] border border-burgundy/50 bg-gradient-to-br from-wine via-charcoal to-void p-8 sm:p-14">
        <div aria-hidden className="absolute -right-20 -top-20 h-80 w-80 rounded-full border border-dashed border-accent/30 [animation:spin-slow_60s_linear_infinite]" />
        <div aria-hidden className="absolute -right-4 top-4 h-48 w-48 rounded-full border border-burgundy" />
        <p className="label-mono text-accent">Registration</p>
        <h2 className="mt-4 max-w-3xl font-display text-[clamp(2rem,5.5vw,4rem)] font-semibold leading-[1.02] tracking-tight">
          The wavefunction is waiting. <br className="hidden sm:block" />Collapse it in your favour.
        </h2>
        <p className="mt-5 max-w-xl text-mist/80">{EVENT.dates.label} · Teams of 4–7 · Up to all 7 modules · Registration closes at the deadline.</p>
        <Link to="/register" className="btn-accent mt-8" data-cursor="ENTER">
          Register Now <span aria-hidden>→</span>
        </Link>
      </div>
    </Reveal>
  )
}
