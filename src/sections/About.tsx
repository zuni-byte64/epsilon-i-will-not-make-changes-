import Reveal from '../components/Reveal'
import SectionHeading from '../components/SectionHeading'

const STATS = [
  { value: '07', label: 'Modules' },
  { value: '03', label: 'Days' },
  { value: '7th', label: 'Edition' },
  { value: '∞', label: 'Possible outcomes' },
]

export default function About() {
  return (
    <Reveal as="section" id="about" className="relative px-5 pb-24 pt-28 md:px-8 md:pb-36 md:pt-40">
      <div className="mx-auto max-w-7xl">
        <SectionHeading
          index="01"
          kicker="About Epsilon"
          title={<>Order is an illusion. <span className="text-accent">Curiosity</span> is the constant.</>}
        />
        <div className="grid gap-12 md:grid-cols-12">
          <div className="space-y-6 text-lg leading-relaxed text-mist/85 md:col-span-6 md:col-start-6">
            <p data-reveal>
              Epsilon is a STEM event for students who like their questions hard and their answers earned. Now in its
              seventh edition, it brings young scientists, engineers, coders and thinkers together to compete,
              collaborate and push past what they thought they knew.
            </p>
            <p data-reveal="1">
              This year’s theme — <strong className="font-semibold text-bone">Quantum Multiverse × Chaos Theory</strong> — is
              about sensitivity to beginnings. In a chaotic system, a difference of a fraction of a decimal place grows
              into a completely different future. Every module at Epsilon VII is one of those futures. Which universe you
              end up in depends on what you choose to explore.
            </p>
          </div>
        </div>
        <dl className="mt-20 grid grid-cols-2 border-t border-bone/10 md:grid-cols-4">
          {STATS.map((s, i) => (
            <div key={s.label} data-reveal={i} className="border-b border-bone/10 py-8 pr-4 md:border-b-0 md:border-r md:px-6 md:first:pl-0 md:last:border-r-0">
              <dt className="label-mono text-[0.6rem] text-mist/60">{s.label}</dt>
              <dd className="mt-3 font-display text-5xl font-semibold text-bone md:text-6xl">{s.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Reveal>
  )
}
