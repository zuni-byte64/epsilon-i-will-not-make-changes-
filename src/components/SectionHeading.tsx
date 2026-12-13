/** `index` is kept for compatibility but no longer shown (clean, minimal page tops). */
export default function SectionHeading({ kicker, title, intro }: { index?: string; kicker: string; title: React.ReactNode; intro?: string }) {
  return (
    <div className="mb-12 max-w-3xl md:mb-16">
      <p data-reveal className="label-mono text-accent">{kicker}</p>
      <h2 data-reveal="1" className="mt-5 font-display text-[clamp(2rem,6vw,4.25rem)] font-semibold leading-[1.02] tracking-tight">
        {title}
      </h2>
      {intro && (
        <p data-reveal="2" className="mt-6 max-w-2xl text-base leading-relaxed text-mist/80 md:text-lg">
          {intro}
        </p>
      )}
    </div>
  )
}
