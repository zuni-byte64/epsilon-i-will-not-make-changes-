/**
 * EVENT DETAILS — edit this file to change what the public website shows.
 * Anything wrapped in [square brackets] is a placeholder that has NOT been
 * confirmed yet. Replace it with the real value when you have it.
 */
export const EVENT = {
  name: 'Epsilon VII',
  edition: 'The 7th Conquest',
  theme: 'Quantum Multiverse × Chaos Theory',
  // Confirmed dates.
  dates: {
    start: '2027-01-15',
    end: '2027-01-17',
    label: '15 – 17 January 2027',
  },
  // Countdown targets the start of day one in the visitor's local time.
  // Change to e.g. '2027-01-15T09:00:00+05:00' once the opening time is confirmed.
  countdownTarget: '2027-01-15T00:00:00',
  venue: 'Alpha College, PECHS',
  city: 'Karachi',
  contact: {
    email: 'epsilon@alpha.edu.pk',
    hours: '[Office hours — to be added]',
  },
  organiser: 'STEM Society',
} as const

/** Official social media accounts (footer + contact page). */
export const SOCIALS = [
  { label: 'Epsilon VII', handle: '@epsilon__vii', url: 'https://www.instagram.com/epsilon__vii/' },
  { label: 'STEM Society', handle: '@stemsociety_', url: 'https://www.instagram.com/stemsociety_/' },
] as const

/** Shown on the CONTACT page only (not on the registration page). */
export const REPRESENTATIVES = [
  { name: 'Osaid Shabbir', role: 'Head of Society', phone: '+92 316 7598156' },
  { name: 'Ayaan Farrukh', role: 'General Secretary', phone: '+92 300 2988335' },
] as const

/**
 * FEE STRUCTURE & DEADLINES (Pakistan time, UTC+05:00).
 * The FINAL registration deadline is also enforced by the database
 * (migration 007; the admin dashboard can change it under "Registration window").
 * The website never calculates or shows a total amount.
 */
export const FEES = {
  delegationFee: 4500,
  perDelegate: {
    earlyBird: { label: 'Early Bird', price: 3000, until: '2026-12-25T23:59:59+05:00', when: 'until 25 December 2026' },
    regular: { label: 'Regular', price: 3500, when: 'after 25 December 2026' },
  },
  earlyBirdDeadlineLabel: '25 December 2026',
  finalDeadline: '2027-01-08T23:59:59+05:00',
  finalDeadlineLabel: '8 January 2027',
} as const

/** Per-delegate rate that applies at a given moment. */
export function feeTierAt(date: Date = new Date()) {
  return date.getTime() <= new Date(FEES.perDelegate.earlyBird.until).getTime() ? FEES.perDelegate.earlyBird : FEES.perDelegate.regular
}
export const formatRs = (n: number) => `Rs. ${n.toLocaleString('en-PK')}`

/** PAYMENT DETAILS — replace the placeholders when you have the real details. */
export const PAYMENT = {
  method: '[Payment method — to be added]',
  accountTitle: '[Account title — to be added]',
  accountNumber: '[Account number / IBAN — to be added]',
  instructions: '[Payment instructions — to be added]',
} as const

export const isPlaceholder = (value: string) => value.trim().startsWith('[')
