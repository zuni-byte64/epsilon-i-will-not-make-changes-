/**
 * Subtle UI sound design with Howler.js.
 * No audio files are downloaded: each sound is synthesised once into a tiny
 * WAV in memory, then played through Howler.
 *
 * Sound is ON by default, except for visitors whose system asks for reduced
 * motion (it starts OFF for them). Nothing plays until the visitor has
 * interacted with the page: audio is only unlocked from a click, tap or key
 * press (or the "Enable sound" button). We never try to get around the
 * browser's autoplay rule. A visitor's on/off choice is remembered.
 */
import { Howl, Howler } from 'howler'

type SoundName = 'hover' | 'click' | 'portal' | 'success' | 'error' | 'ambient' | 'intro' | 'nav' | 'slide' | 'open' | 'close' | 'tick'

const RATE = 22050

function wavUrl(samples: Float32Array): string {
  const buf = new ArrayBuffer(44 + samples.length * 2)
  const v = new DataView(buf)
  const w = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)))
  w(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); w(8, 'WAVE'); w(12, 'fmt ')
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
  v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true)
  w(36, 'data'); v.setUint32(40, samples.length * 2, true)
  for (let i = 0; i < samples.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 0x7fff, true)
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }))
}

/**
 * Every sound is normalised to full scale (peak 0.95), so phones — whose
 * small speakers are quiet — can play it as loud as possible. The returned
 * `peak` is the original level, used to keep desktop loudness unchanged.
 */
function synth(seconds: number, fn: (t: number, p: number) => number): { url: string; peak: number } {
  const n = Math.floor(seconds * RATE)
  const out = new Float32Array(n)
  let peak = 0
  for (let i = 0; i < n; i++) {
    out[i] = fn(i / RATE, i / n)
    peak = Math.max(peak, Math.abs(out[i]))
  }
  const k = peak > 0 ? 0.95 / peak : 1
  for (let i = 0; i < n; i++) out[i] *= k
  return { url: wavUrl(out), peak }
}

const TAU = Math.PI * 2
const recipes: Record<SoundName, () => { url: string; peak: number }> = {
  hover: () => synth(0.06, (t, p) => Math.sin(TAU * 1800 * t) * (1 - p) ** 3 * 0.25),
  click: () => synth(0.12, (t, p) => (Math.sin(TAU * (520 - 300 * p) * t) * 0.5 + Math.sin(TAU * 1040 * t) * 0.15) * (1 - p) ** 2),
  portal: () =>
    synth(0.9, (t, p) => {
      const f = 90 + 500 * p * p
      return (Math.sin(TAU * f * t) * 0.35 + (Math.random() * 2 - 1) * 0.05) * Math.sin(Math.PI * p)
    }),
  success: () =>
    synth(0.7, (t, p) => {
      const notes = [523.25, 659.25, 783.99]
      const k = Math.min(2, Math.floor(p * 3))
      return Math.sin(TAU * notes[k] * t) * 0.3 * (1 - ((p * 3) % 1)) ** 1.5
    }),
  error: () => synth(0.25, (t, p) => Math.sign(Math.sin(TAU * 140 * t)) * 0.12 * (1 - p)),
  intro: () =>
    // Atmospheric opening: a deep cosmic swell, a shimmer of high partials,
    // a rising arpeggio and a few soft "data" blips. ~2.6 s, fades out.
    synth(2.6, (t, p) => {
      const env = Math.sin(Math.PI * Math.min(1, p * 1.25)) ** 1.4
      const swell = (Math.sin(TAU * (55 + 90 * p * p) * t) * 0.2 + Math.sin(TAU * (82.5 + 135 * p * p) * t) * 0.09) * env
      // Upper harmonics of the swell: phone speakers cannot play the deep notes above.
      const body = (Math.sin(TAU * (220 + 360 * p * p) * t) * 0.07 + Math.sin(TAU * (330 + 540 * p * p) * t) * 0.04) * env
      const shimmer = (Math.sin(TAU * 2637 * t) * Math.sin(TAU * 3.1 * t) + Math.sin(TAU * 3520 * t) * Math.sin(TAU * 4.7 * t)) * 0.018 * Math.sin(Math.PI * p)
      const notes = [220, 329.63, 440, 659.25, 880]
      let arp = 0
      notes.forEach((f, k) => {
        const start = 0.55 + k * 0.19
        if (t > start) arp += Math.sin(TAU * f * (t - start)) * 0.13 * Math.exp(-(t - start) * 3)
      })
      let blips = 0
      ;[1.55, 1.7, 1.95].forEach((start, k) => {
        if (t > start && t < start + 0.05) blips += Math.sin(TAU * (1760 + k * 440) * (t - start)) * 0.07 * (1 - (t - start) / 0.05)
      })
      return swell + body + shimmer + arp + blips
    }),
  slide: () => synth(0.22, (t, p) => (Math.sin(TAU * (420 + 380 * p) * t) * 0.22 + (Math.random() * 2 - 1) * 0.03) * Math.sin(Math.PI * p)),
  open: () => synth(0.18, (t, p) => (Math.sin(TAU * (500 + 400 * p) * t) * 0.28 + Math.sin(TAU * 1500 * t) * 0.05) * (1 - p) ** 2),
  close: () => synth(0.16, (t, p) => Math.sin(TAU * (800 - 380 * p) * t) * 0.24 * (1 - p) ** 2),
  tick: () => synth(0.05, (t, p) => Math.sin(TAU * 2200 * t) * (1 - p) ** 4 * 0.3),
  nav: () =>
    synth(0.32, (t, p) => (Math.sin(TAU * (320 + 700 * p) * t) * 0.32 + Math.sin(TAU * (640 + 1400 * p) * t) * 0.06) * (1 - p) ** 2.2),
  ambient: () =>
    // 8-second seamless drone: frequencies chosen to complete whole cycles.
    synth(8, (t) => {
      const lfo = 0.5 + 0.5 * Math.sin((TAU * t) / 8)
      return (
        Math.sin(TAU * 55 * t) * 0.18 +
        Math.sin(TAU * 82.5 * t) * 0.1 * lfo +
        Math.sin(TAU * 110.25 * t) * 0.05 * (1 - lfo)
      )
    }),
}

const volumes: Record<SoundName, number> = {
  hover: 0.1, click: 0.25, portal: 0.38, success: 0.45, error: 0.35, ambient: 0.08, intro: 0.45, nav: 0.26,
  slide: 0.22, open: 0.22, close: 0.18, tick: 0.18,
}

/** Touch devices: as loud as possible (the sounds are already normalised). */
const mobileVolumes: Record<SoundName, number> = {
  hover: 0.6, click: 1, portal: 1, success: 1, error: 0.9, ambient: 0.45, intro: 1, nav: 1,
  slide: 1, open: 1, close: 0.95, tick: 0.9,
}
const isTouch = () => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches

const PREF_KEY = 'epsilon-sound' // 'on' | 'off' — only written when the visitor changes it
function readPref(): boolean {
  try {
    const saved = localStorage.getItem(PREF_KEY)
    if (saved) return saved === 'on'
  } catch {
    /* storage unavailable */
  }
  return !prefersReducedMotion()
}
function prefersReducedMotion(): boolean {
  try {
    return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

let enabled = readPref()
let unlocked = false
let introPlayed = false
const cache = new Map<SoundName, Howl>()
const lastPlay = new Map<SoundName, number>()
const listeners = new Set<(s: { on: boolean; unlocked: boolean }) => void>()
const notify = () => listeners.forEach((l) => l({ on: enabled, unlocked }))

function volumeFor(name: SoundName, peak: number): number {
  return isTouch() ? mobileVolumes[name] : Math.min(1, volumes[name] * (peak / 0.95))
}

const levels = new Map<SoundName, number>()
function get(name: SoundName): Howl {
  let h = cache.get(name)
  if (!h) {
    const { url, peak } = recipes[name]()
    const vol = volumeFor(name, peak)
    levels.set(name, vol)
    h = new Howl({ src: [url], format: ['wav'], volume: vol, loop: name === 'ambient' })
    cache.set(name, h)
  }
  return h
}

function startAmbient() {
  if (prefersReducedMotion()) return // no continuous drone for reduced-motion visitors
  const amb = get('ambient')
  if (!amb.playing()) amb.play()
  amb.fade(0, levels.get('ambient') ?? volumes.ambient, 1500)
}

function playIntroOnce() {
  if (introPlayed) return
  introPlayed = true
  try {
    if (sessionStorage.getItem('eps-intro-sound') === '1') return
    sessionStorage.setItem('eps-intro-sound', '1')
  } catch {
    /* storage unavailable: still play once */
  }
  get('intro').play()
}

function markUnlocked() {
  if (unlocked) return
  unlocked = true
  if (enabled) {
    playIntroOnce()
    startAmbient()
  }
  notify()
}

/** Resume audio. Only ever called from a visitor gesture (click, tap, key). */
async function tryUnlock(): Promise<boolean> {
  if (unlocked) return true
  const ctx = Howler.ctx
  if (!ctx) {
    // No Web Audio (very old browsers): HTML5 audio needs a gesture anyway.
    return false
  }
  try {
    if (ctx.state !== 'running') await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 250))])
  } catch {
    /* blocked by the browser's autoplay policy */
  }
  if (ctx.state === 'running') {
    markUnlocked()
    return true
  }
  return false
}

let started = false
export const sound = {
  isEnabled: () => enabled,
  isUnlocked: () => unlocked,
  subscribe(fn: (s: { on: boolean; unlocked: boolean }) => void) {
    listeners.add(fn)
    return () => void listeners.delete(fn)
  },
  /**
   * Called once when the public site mounts. Nothing plays yet: audio is
   * unlocked at the visitor's first click, tap or key press.
   */
  start() {
    if (started || typeof window === 'undefined') return
    started = true
    Howler.mute(!enabled)
    Howler.volume(isTouch() ? 1 : 0.8)
    // iPhone/iPad (Safari 17+): play like media, so the ring/silent switch
    // does not mute the site. Older browsers ignore this.
    try {
      const nav = navigator as Navigator & { audioSession?: { type: string } }
      if (nav.audioSession) nav.audioSession.type = 'playback'
    } catch {
      /* not supported */
    }
    const onGesture = () => {
      if (!enabled) return // sound is off: do not touch the audio system at all
      void tryUnlock().then((ok) => {
        if (ok) {
          window.removeEventListener('pointerdown', onGesture, true)
          window.removeEventListener('keydown', onGesture, true)
          window.removeEventListener('touchend', onGesture, true)
        }
      })
    }
    window.addEventListener('pointerdown', onGesture, true)
    window.addEventListener('keydown', onGesture, true)
    window.addEventListener('touchend', onGesture, true)
  },
  /** Ask the browser to start audio (call from a click). */
  unlock: () => tryUnlock(),
  setEnabled(on: boolean) {
    enabled = on
    try {
      localStorage.setItem(PREF_KEY, on ? 'on' : 'off')
    } catch {
      /* private mode: preference lasts for this visit only */
    }
    Howler.mute(!on)
    if (on) {
      void tryUnlock().then((ok) => ok && startAmbient())
    } else {
      get('ambient').stop()
    }
    notify()
  },
  play(name: Exclude<SoundName, 'ambient'>) {
    if (!enabled || !unlocked) return
    const now = performance.now()
    if (now - (lastPlay.get(name) ?? -1e9) < (name === 'hover' ? 140 : 90)) return // no doubled sounds from one click
    lastPlay.set(name, now)
    get(name).play()
  },
}
