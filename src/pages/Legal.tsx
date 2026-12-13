import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { EVENT, FEES, formatRs } from '../config/event'
import { FORM_RULES_VERSION } from '../config/forms'
import { usePageTitle } from '../lib/usePageTitle'

function LegalPage({ kicker, title, children }: { kicker: string; title: string; children: ReactNode }) {
  return (
    <article className="px-5 pb-24 pt-28 md:px-8 md:pt-36">
      <div className="mx-auto max-w-3xl">
        <p className="label-mono text-accent">{kicker}</p>
        <h1 className="mt-4 font-display text-[clamp(2.2rem,6vw,3.8rem)] font-semibold leading-[1.02] tracking-tight">{title}</h1>
        <div className="legal mt-10 space-y-8 text-base leading-relaxed text-mist/85 [&_h2]:mb-3 [&_h2]:font-display [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-bone [&_li]:ml-5 [&_li]:list-disc [&_li]:pl-1 [&_ul]:space-y-1.5">
          {children}
        </div>
        <p className="mt-12 border-t border-bone/10 pt-6 text-xs text-mist/50">Version {FORM_RULES_VERSION}. Items in [brackets] are still to be confirmed by the organisers.</p>
      </div>
    </article>
  )
}

export function PrivacyPage() {
  usePageTitle('Privacy notice')
  const email = EVENT.contact.email
  return (
    <LegalPage kicker="Privacy notice" title="How we handle your data">
      <section>
        <h2>Who we are</h2>
        <p>
          This website is run by the organisers of {EVENT.name} ([organising institution — to be added]). For any question about your data,
          contact us at {email}.
        </p>
      </section>
      <section>
        <h2>What we collect</h2>
        <ul>
          <li><strong>Your account:</strong> your name, email address and a password (stored by Supabase Auth only as a secure hash — we never see it). If you sign up with Google, Google shares your name and email address with us.</li>
          <li><strong>Team registration:</strong> team name; the team leader’s name, email, phone number, institution and level of study; each other member’s name, level of study, email address and contact number; the modules chosen; and any notes you choose to add.</li>
          <li><strong>Student ambassador applications:</strong> name, email, phone number, institution, level of study, an optional social profile and your answer about why you want to apply.</li>
          <li><strong>Consent records:</strong> that you agreed to the rules and this notice, and confirmed parent/guardian consent where needed, with the version of the form.</li>
          <li><strong>Security data:</strong> a one-way scrambled (hashed) form of your IP address, used to stop spam and repeated attempts. We do not store your IP address itself.</li>
        </ul>
        <p>For each member we ask only for their name, level of study, email address and contact number, so that we can reach them about the event. Please do not include sensitive information (for example medical details) in the notes unless it is needed for accessibility support.</p>
      </section>
      <section>
        <h2>Why we use it</h2>
        <ul>
          <li>to register teams and organise the event and its modules;</li>
          <li>to contact the team leader or applicant about Epsilon VII;</li>
          <li>to keep the event safe and to prevent fake or repeated submissions.</li>
        </ul>
        <p>We do not sell your data, use it for advertising, or add you to marketing lists.</p>
      </section>
      <section>
        <h2>Participants under 18</h2>
        <p>
          Many participants are under 18. When registering, the team leader must confirm that the parent or guardian of every member under 18 has agreed to
          their participation and to their details being shared with us. Ambassador applicants under 18 must have their parent or guardian’s agreement. A parent or
          guardian can contact us at any time to see, correct or remove a child’s details.
        </p>
      </section>
      <section>
        <h2>Who can see it</h2>
        <p>
          Only authorised Epsilon administrators, who must sign in with a password <em>and</em> a second security step (an authenticator app). Ordinary accounts
          cannot see any registration. The data is stored by our service providers: Supabase (database and accounts), Google (the organisers’ registration
          spreadsheet in Google Sheets, and Google sign-in if you choose it), Vercel (website hosting) and Cloudflare (the “I am human” security check on the
          forms, when it is switched on, which processes technical information about your browser).
        </p>
      </section>
      <section>
        <h2>How long we keep it</h2>
        <p>
          We keep registration and application details only as long as needed to run the event and deal with follow-up questions. Personal details are removed
          (anonymised) no later than [6 months — to be confirmed] after the event ends on 17 January 2027. Records are kept afterwards only in anonymous form
          for statistics.
        </p>
      </section>
      <section>
        <h2>Your choices and rights</h2>
        <p>
          You can ask us to show you, correct, or delete the details we hold about you or your child by emailing {email}. Deleting the details of a registered
          team member may affect the team’s entry.
        </p>
      </section>
      <section>
        <h2>Cookies and browser storage</h2>
        <p>
          We do not use advertising or analytics cookies. The site stores only a small “intro already shown” flag for the current tab. Form answers are never
          saved in your browser.
        </p>
      </section>
    </LegalPage>
  )
}

export function RulesPage() {
  usePageTitle('Rules')
  return (
    <LegalPage kicker="Competition rules" title="Rules of the multiverse">
      <section>
        <h2>Teams</h2>
        <ul>
          <li>Epsilon VII is a <strong>team</strong> event. Individual entries are not accepted.</li>
          <li>Every team has <strong>4 to 7 members</strong> in total, including the team leader.</li>
          <li>The team leader registers the team, is the main contact, and must provide a working email address and phone number.</li>
          <li>Every member needs their own email address and contact number.</li>
          <li>Each person can be registered only <strong>once</strong>: an email address already used by a team leader or member in another team is refused.</li>
        </ul>
      </section>
      <section>
        <h2>Modules</h2>
        <ul>
          <li>Each team may enter <strong>up to all 7 modules</strong> (minimum 1).</li>
          <li><Link to="/modules" className="text-accent underline underline-offset-2">See all modules</Link>. Detailed rules for each module will be published here: [module rules — to be announced].</li>
        </ul>
      </section>
      <section>
        <h2>Deadline</h2>
        <ul>
          <li>Delegation fee: {formatRs(FEES.delegationFee)}.</li>
          <li>Per delegate fee: {formatRs(FEES.perDelegate.earlyBird.price)} per delegate {FEES.perDelegate.earlyBird.when}; {formatRs(FEES.perDelegate.regular.price)} per delegate {FEES.perDelegate.regular.when}.</li>
          <li>Final deadline: {FEES.finalDeadlineLabel}. Registrations submitted after it are automatically refused.</li>
          <li>The event takes place on {EVENT.dates.label}.</li>
        </ul>
      </section>
      <section>
        <h2>Conduct</h2>
        <ul>
          <li>Everyone taking part is expected to behave respectfully towards other participants, volunteers and staff.</li>
          <li>Details given in the registration must be accurate. The organisers may contact the team leader to confirm them.</li>
          <li>[Additional rules and eligibility — to be announced]</li>
        </ul>
      </section>
    </LegalPage>
  )
}
