import { useEffect, useState } from 'react'
import { sound } from '../lib/sound'

export default function SoundToggle({ className = '' }: { className?: string }) {
  const [on, setOn] = useState(sound.isEnabled())
  useEffect(() => sound.subscribe((s) => setOn(s.on)), [])
  return (
    <button
      type="button"
      data-sound="off"
      data-testid="sound-toggle"
      onClick={() => {
        sound.setEnabled(!on)
        if (!on) setTimeout(() => sound.play('click'), 60)
      }}
      aria-pressed={on}
      aria-label={on ? 'Sound is on. Turn sound off' : 'Sound is off. Turn sound on'}
      title={on ? 'Turn sound off' : 'Turn sound on'}
      data-cursor={on ? 'MUTE' : 'SOUND'}
      className={`group flex h-10 items-center gap-2 rounded-full border px-3 transition-colors hover:border-accent/70 ${on ? 'border-accent/40' : 'border-bone/15'} ${className}`}
    >
      <span className="flex h-4 items-end gap-[3px]" aria-hidden>
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            className={`w-[2px] rounded-full ${on ? 'bg-accent' : 'bg-mist/50'}`}
            style={{
              height: on ? undefined : 3,
              animation: on ? `eq 0.${7 + i}s ease-in-out ${i * 0.1}s infinite alternate` : 'none',
            }}
          />
        ))}
      </span>
      <span className="label-mono hidden whitespace-nowrap text-[0.6rem] text-mist sm:inline xl:hidden 2xl:inline">{on ? 'Sound on' : 'Sound off'}</span>
      <style>{`@keyframes eq{from{height:3px}to{height:16px}}`}</style>
    </button>
  )
}
