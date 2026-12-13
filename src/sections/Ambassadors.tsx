import Reveal from '../components/Reveal'
import SectionHeading from '../components/SectionHeading'
import DynamicForm from '../components/DynamicForm'
import { AMBASSADOR_FIELDS } from '../config/forms'
import FormGate from '../components/FormGate'

const ROLE = [
  { k: 'Represent', v: 'Be Epsilon’s voice at your school or college.' },
  { k: 'Connect', v: 'Bring your classmates into the multiverse and help them find their module.' },
  { k: 'Lead', v: 'Coordinate with the Epsilon team as the event comes together.' },
]

export default function Ambassadors() {
  return (
    <Reveal as="section" id="ambassadors" className="relative px-5 pb-24 pt-28 md:px-8 md:pb-36 md:pt-40">
      <div className="mx-auto grid max-w-7xl gap-12 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <SectionHeading
            index="04"
            kicker="Student ambassadors"
            title={<>Become an <span className="text-accent">observer</span> who changes the outcome.</>}
            intro="Epsilon is looking for student ambassadors. Tell us about yourself and the institution you would represent."
          />
          <ul className="space-y-5">
            {ROLE.map((r, i) => (
              <li key={r.k} data-reveal={i} className="flex gap-5 border-t border-bone/10 pt-5">
                <span className="label-mono w-24 shrink-0 pt-1 text-[0.6rem] text-ember">{r.k}</span>
                <span className="text-mist/80">{r.v}</span>
              </li>
            ))}
          </ul>
          <p data-reveal className="mt-8 text-sm text-mist/50">[Ambassador benefits and selection timeline — to be announced]</p>
        </div>
        <div data-reveal className="panel rounded-3xl p-6 sm:p-8 lg:col-span-7">
          <h3 className="mb-6 font-display text-xl font-semibold">Ambassador application</h3>
          <FormGate kind="ambassador" label="ambassador applications">
            {(onClosed) => (
              <DynamicForm
                kind="ambassador"
                fields={AMBASSADOR_FIELDS}
                onClosed={onClosed}
                submitLabel="Send application"
                success={{
                  title: 'Application received',
                  body: 'Thank you for applying to be an Epsilon student ambassador. The team will review your application and get in touch.',
                  idLabel: 'Your application ID',
                  againLabel: 'Submit another application',
                }}
              />
            )}
          </FormGate>
        </div>
      </div>
    </Reveal>
  )
}
