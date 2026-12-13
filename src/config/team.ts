/**
 * OUR TEAM — edit this file to update the team page.
 *
 * photo: optional. Put the picture in  public/team/  (e.g. public/team/osaid.jpg)
 *        and write 'team/osaid.jpg' here. Leave '' to show initials instead.
 * module: for supervisors, the module's slug from src/config/modules.ts.
 * Supervisors: leave name '' while the supervisor is still to be selected —
 *   the card then shows "To be selected".
 */
export interface TeamMember {
  name: string
  role: string
  photo: string
  module?: string
}

export const LEADERSHIP: TeamMember[] = [
  { name: 'Osaid Shabbir', role: 'Head of Society', photo: '' },
  { name: 'Ayaan Farrukh', role: 'General Secretary', photo: '' },
  { name: 'Zunaira Uzair', role: 'Head of IT', photo: '' },
  { name: 'Mujtaba Raza', role: 'Head of Media', photo: '' },
  { name: 'Aamna Adnan', role: 'Head of Marketing', photo: '' },
  { name: 'Abdul Rahman', role: 'Head of Logistics', photo: '' },
  { name: 'Umar Ather', role: 'Head of Operations', photo: '' },
  { name: 'Fatima Mustafa', role: 'Head of Creatives', photo: '' },
]

export const SUPERVISORS: TeamMember[] = [
  { name: '', role: 'Supervisor', module: 'neural-paradox', photo: '' },
  { name: '', role: 'Supervisor', module: 'organic-odyssey', photo: '' },
  { name: '', role: 'Supervisor', module: 'industrial-insurgence', photo: '' },
  { name: '', role: 'Supervisor', module: 'binary-breakdown', photo: '' },
  { name: '', role: 'Supervisor', module: 'mecha-forge', photo: '' },
  { name: '', role: 'Supervisor', module: 'logical-labyrinth', photo: '' },
  { name: '', role: 'Supervisor', module: 'cosmic-aftermath', photo: '' },
]
