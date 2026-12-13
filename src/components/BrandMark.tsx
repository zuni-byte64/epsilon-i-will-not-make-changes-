const LOGO = `${import.meta.env.BASE_URL}brand/epsilon-logo.svg`

/**
 * The official Epsilon logo (public/brand/epsilon-logo.svg), used unchanged.
 * Its size follows the surrounding font size (className text-xl, text-5xl, …),
 * and its width follows from the logo's own proportions (755 × 199.6).
 */
export default function BrandMark({ className = '', subtitle = false, center = false }: { className?: string; subtitle?: boolean; center?: boolean }) {
  return (
    <span className={`inline-flex flex-col leading-none ${center ? 'items-center text-center' : 'items-start'} ${className}`}>
      <img src={LOGO} alt="Epsilon" width={755} height={200} draggable={false} className="block h-[1.05em] w-auto max-w-none shrink-0 select-none" data-testid="brand-logo" />
      {subtitle && (
        <span className="label-mono mt-3 whitespace-nowrap text-[0.32em] tracking-[0.45em] text-mist/80 sm:text-[0.5em] sm:tracking-[0.55em]">The 7th Conquest</span>
      )}
    </span>
  )
}
