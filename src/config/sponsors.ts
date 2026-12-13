/**
 * SPONSORS — edit this file to add your sponsors.
 *
 * For each sponsor:
 *   name:  the sponsor's name (shown on the page)
 *   logo:  optional. Put the logo file in  public/sponsors/  (for example
 *          public/sponsors/acme.png) and write 'sponsors/acme.png' here.
 *          Leave '' to show the name as text instead.
 *   url:   optional website link, e.g. 'https://example.com'. Leave '' for none.
 *
 * Anything in [square brackets] is a placeholder. Delete a whole line to
 * remove a placeholder, or delete a whole tier if you don't need it.
 */
export interface Sponsor {
  name: string
  logo: string
  url: string
}
export interface SponsorTier {
  tier: string
  note: string
  size: 'xl' | 'lg' | 'md'
  sponsors: Sponsor[]
}

export const SPONSOR_TIERS: SponsorTier[] = [
  {
    tier: 'Title sponsor',
    note: 'Presenting Epsilon VII',
    size: 'xl',
    sponsors: [{ name: '[Title sponsor — to be announced]', logo: '', url: '' }],
  },
  {
    tier: 'Gold sponsors',
    note: '',
    size: 'lg',
    sponsors: [
      { name: '[Gold sponsor]', logo: '', url: '' },
      { name: '[Gold sponsor]', logo: '', url: '' },
    ],
  },
  {
    tier: 'Silver sponsors',
    note: '',
    size: 'md',
    sponsors: [
      { name: '[Silver sponsor]', logo: '', url: '' },
      { name: '[Silver sponsor]', logo: '', url: '' },
      { name: '[Silver sponsor]', logo: '', url: '' },
    ],
  },
  {
    tier: 'Partners',
    note: 'Media, community and academic partners',
    size: 'md',
    sponsors: [
      { name: '[Partner]', logo: '', url: '' },
      { name: '[Partner]', logo: '', url: '' },
      { name: '[Partner]', logo: '', url: '' },
      { name: '[Partner]', logo: '', url: '' },
    ],
  },
]

/** Shown at the bottom of the sponsors page. */
export const SPONSOR_PITCH =
  'Want your organisation in the multiverse? Partner with Epsilon VII and reach hundreds of the brightest O and A Level students in Karachi.'
