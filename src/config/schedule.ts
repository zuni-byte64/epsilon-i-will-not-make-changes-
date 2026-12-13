/**
 * EVENT SCHEDULE — the three dates are confirmed; individual sessions are
 * placeholders. Replace each `[ ... ]` entry when the programme is finalised.
 * Add or remove items freely; the layout adapts.
 */
export interface ScheduleItem {
  time: string
  title: string
  detail?: string
}
export interface ScheduleDay {
  day: string
  date: string
  weekday: string
  codename: string
  items: ScheduleItem[]
}

const tba = (n: number): ScheduleItem[] =>
  Array.from({ length: n }, (_, i) => ({
    time: '[Time TBA]',
    title: `[Session ${i + 1} — to be announced]`,
    detail: '[Details to be added]',
  }))

export const SCHEDULE: ScheduleDay[] = [
  { day: '01', date: '15 January 2027', weekday: 'Friday', codename: 'Entanglement', items: tba(4) },
  { day: '02', date: '16 January 2027', weekday: 'Saturday', codename: 'Divergence', items: tba(4) },
  { day: '03', date: '17 January 2027', weekday: 'Sunday', codename: 'Collapse', items: tba(4) },
]
