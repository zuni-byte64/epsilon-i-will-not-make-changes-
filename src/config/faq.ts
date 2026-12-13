/**
 * FREQUENTLY ASKED QUESTIONS — edit, reorder or add questions here.
 * Questions are grouped into categories. Each entry needs a question `q` and an
 * answer `a`; separate paragraphs with a blank line (\n\n).
 * `pending: true` marks an answer the organisers still have to confirm — it is
 * shown with a "to be confirmed" note instead of guessing.
 */
import { EVENT, FEES, formatRs } from './event'

export interface Faq {
  q: string
  a: string
  pending?: boolean
}
export interface FaqCategory {
  id: string
  title: string
  items: Faq[]
}

export const FAQ_CATEGORIES: FaqCategory[] = [
  {
    id: 'event',
    title: 'About the event',
    items: [
      {
        q: 'What is Epsilon VII?',
        a: `Epsilon VII — The 7th Conquest — is a three-day STEM event organised by the ${EVENT.organiser}, with seven competitive modules across science, technology, engineering and mathematics.`,
      },
      { q: 'When and where is it?', a: `${EVENT.dates.label}, at ${EVENT.venue}, ${EVENT.city}.` },
      {
        q: 'Who can take part?',
        a: 'School students from Pre O Level up to A Level / Intermediate, registering as a team. The registration form accepts Pre O Level, O Level / Matric and A Level / Intermediate.',
        pending: true,
      },
    ],
  },
  {
    id: 'teams',
    title: 'Teams & modules',
    items: [
      { q: 'How big must a team be? Can I register on my own?', a: 'Every team has 4 to 7 people, including the team leader (the leader plus 3 to 6 members). Individual entries are not accepted.' },
      { q: 'How many modules can our team enter?', a: 'At least one module per team, and up to all seven. The form will not let you submit without choosing a module.' },
      {
        q: 'Can someone be in more than one team?',
        a: 'No. Each participant is identified by their email address and can be registered only once — as a team leader or as a member. If an email is already registered, the form will tell you.',
      },
    ],
  },
  {
    id: 'registration',
    title: 'Registration & accounts',
    items: [
      {
        q: 'Do I need an account to register?',
        a: 'Yes. The team leader first creates an account with their full name, email address and a password (or signs up with Google), then fills in the registration form.',
      },
      { q: 'When does registration close?', a: `The final registration deadline is ${FEES.finalDeadlineLabel}. After that the registration form closes automatically.` },
      {
        q: 'How do I know our registration worked?',
        a: 'As soon as you submit, the website shows a unique team registration ID (for example EPS27-ABC123). Save it and share it with your team.',
      },
      { q: 'We made a mistake in our registration. What should we do?', a: 'Do not submit a second registration. Contact the representatives listed on the Contact page with your team registration ID.' },
      { q: 'Do participants under 18 need permission?', a: 'Yes. The team leader must confirm that the parent or guardian of every member under 18 has agreed to their participation.' },
    ],
  },
  {
    id: 'fees',
    title: 'Fees & payment',
    items: [
      {
        q: 'How much does it cost?',
        a: `Delegation fee: ${formatRs(FEES.delegationFee)}.\n\nPer delegate fee: ${formatRs(FEES.perDelegate.earlyBird.price)} per delegate ${FEES.perDelegate.earlyBird.when}, and ${formatRs(FEES.perDelegate.regular.price)} per delegate ${FEES.perDelegate.regular.when}.`,
      },
      {
        q: 'How do we pay?',
        a: 'Payment details are listed on the registration page.',
        pending: true,
      },
    ],
  },
  {
    id: 'contact',
    title: 'Contact',
    items: [
      { q: 'How can we contact the organisers?', a: `Email ${EVENT.contact.email}, message us on Instagram, or call the representatives listed on the Contact page.` },
    ],
  },
]

/** Every question in order (used by tests and anywhere a flat list is handy). */
export const FAQS: Faq[] = FAQ_CATEGORIES.flatMap((c) => c.items)
