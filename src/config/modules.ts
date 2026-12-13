/**
 * The seven modules. The `slug` values MUST match the rows inserted into the
 * `public.modules` table by the Supabase migration, because the database
 * checks every registration against that table.
 */
export type ModuleSlug =
  | 'cosmic-aftermath'
  | 'organic-odyssey'
  | 'logical-labyrinth'
  | 'mecha-forge'
  | 'binary-breakdown'
  | 'neural-paradox'
  | 'industrial-insurgence'

export interface EpsilonModule {
  slug: ModuleSlug
  index: string
  name: string
  discipline: string
  tagline: string
  description: string
  glyph: 'orbit' | 'helix' | 'maze' | 'gear' | 'binary' | 'neuron' | 'factory'
  isNew?: boolean
}

export const MODULES: EpsilonModule[] = [
  {
    slug: 'cosmic-aftermath',
    index: '01',
    name: 'Cosmic Aftermath',
    discipline: 'Physics',
    tagline: 'What survives when the universe breaks its own rules?',
    description:
      'From falling apples to collapsing stars, Cosmic Aftermath tests how you read the laws that hold reality together — mechanics, waves, electromagnetism and the strange physics at the edge of the observable universe.',
    glyph: 'orbit',
  },
  {
    slug: 'organic-odyssey',
    index: '02',
    name: 'Organic Odyssey',
    discipline: 'Biology & Chemistry',
    tagline: 'Life is chemistry that learned to remember.',
    description:
      'A journey through the molecules and mechanisms of living systems. Organic Odyssey brings biology and chemistry together, from reaction pathways and the periodic table to cells, genetics and the chemistry of life itself.',
    glyph: 'helix',
  },
  {
    slug: 'logical-labyrinth',
    index: '03',
    name: 'Logical Labyrinth',
    discipline: 'Mathematics',
    tagline: 'Every maze has a proof. Find it before it finds you.',
    description:
      'Patterns, proofs and puzzles that reward clear thinking over memorisation. Logical Labyrinth challenges you to navigate problems in number, structure, probability and logic — where one elegant idea opens every door.',
    glyph: 'maze',
  },
  {
    slug: 'mecha-forge',
    index: '04',
    name: 'Mecha Forge',
    discipline: 'Robotics',
    tagline: 'Design it. Build it. Make it move.',
    description:
      'Where engineering meets intent. Mecha Forge is for builders who like to see ideas take physical form — combining mechanics, electronics and control to create machines that sense, decide and act.',
    glyph: 'gear',
  },
  {
    slug: 'binary-breakdown',
    index: '05',
    name: 'Binary Breakdown',
    discipline: 'Coding',
    tagline: 'Zeros, ones, and everything in between.',
    description:
      'A test of algorithmic thinking under pressure. Binary Breakdown asks you to decompose problems, write clean logic and debug your way out of chaos — the language is yours, the reasoning must be flawless.',
    glyph: 'binary',
  },
  {
    slug: 'neural-paradox',
    index: '06',
    name: 'Neural Paradox',
    discipline: 'Psychology & Criminology',
    tagline: 'The mind is the crime scene.',
    description:
      'Step inside the human mind to understand behaviour, motive and deception. Neural Paradox blends psychology and criminology — reading evidence, profiling decisions and questioning what people do and why.',
    glyph: 'neuron',
  },
  {
    slug: 'industrial-insurgence',
    index: '07',
    name: 'Industrial Insurgence',
    discipline: 'Industry & Innovation',
    tagline: 'Rewire the systems that build the world.',
    description:
      'Epsilon’s newest frontier. Industrial Insurgence looks at how ideas become products and systems at scale — challenging you to rethink processes, resources and design for a smarter, more sustainable industry.',
    glyph: 'factory',
    isNew: true,
  },
]

export const moduleName = (slug: string) => MODULES.find((m) => m.slug === slug)?.name ?? slug
