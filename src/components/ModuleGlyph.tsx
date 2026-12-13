import type { EpsilonModule } from '../config/modules'

/** Line-art emblem for each module. Pure SVG: tiny and crisp at any size. */
export default function ModuleGlyph({ glyph, className = '' }: { glyph: EpsilonModule['glyph']; className?: string }) {
  const common = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      {glyph === 'orbit' && (
        <g {...common}>
          <circle cx="32" cy="32" r="7" />
          <ellipse cx="32" cy="32" rx="26" ry="10" transform="rotate(-25 32 32)" />
          <ellipse cx="32" cy="32" rx="26" ry="10" transform="rotate(35 32 32)" strokeDasharray="2 4" />
          <circle cx="54" cy="22" r="2" fill="currentColor" />
        </g>
      )}
      {glyph === 'helix' && (
        <g {...common}>
          <path d="M20 6c0 13 24 13 24 26S20 45 20 58" />
          <path d="M44 6c0 13-24 13-24 26s24 13 24 26" />
          {[13, 24, 40, 51].map((y) => <path key={y} d={`M25 ${y}h14`} strokeDasharray="2 3" />)}
        </g>
      )}
      {glyph === 'maze' && (
        <g {...common}>
          <path d="M8 8h48v48H8z" />
          <path d="M8 20h36M20 32h36M8 44h36M20 20v12M44 44v12M32 8v12" />
          <circle cx="50" cy="50" r="2" fill="currentColor" />
        </g>
      )}
      {glyph === 'gear' && (
        <g {...common}>
          <circle cx="32" cy="32" r="9" />
          <path d="M32 6v8M32 50v8M6 32h8M50 32h8M13.6 13.6l5.7 5.7M44.7 44.7l5.7 5.7M13.6 50.4l5.7-5.7M44.7 19.3l5.7-5.7" />
          <circle cx="32" cy="32" r="18" strokeDasharray="3 3" />
        </g>
      )}
      {glyph === 'binary' && (
        <g {...common}>
          <path d="M10 14v14M18 14h6v14h-6zM34 14h6v14h-6zM50 14v14" />
          <path d="M10 36h6v14h-6zM26 36v14M34 36h6v14h-6zM50 36v14" opacity="0.5" />
        </g>
      )}
      {glyph === 'neuron' && (
        <g {...common}>
          <circle cx="32" cy="32" r="6" />
          <path d="M32 26V10M26 34l-14 8M38 34l14 8M28 28l-12-12M36 28l12-12M32 38v16" />
          <circle cx="32" cy="8" r="2" /><circle cx="10" cy="43" r="2" /><circle cx="54" cy="43" r="2" />
          <circle cx="14" cy="14" r="2" /><circle cx="50" cy="14" r="2" /><circle cx="32" cy="56" r="2" />
        </g>
      )}
      {glyph === 'factory' && (
        <g {...common}>
          <path d="M6 56V30l14 9V30l14 9V30l14 9V14h10v42z" />
          <path d="M14 48h6M26 48h6M38 48h6" />
          <path d="M53 10c2-3 6-3 6-6" strokeDasharray="2 3" />
        </g>
      )}
    </svg>
  )
}
