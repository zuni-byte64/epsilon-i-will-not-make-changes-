import { useMemo } from 'react'
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom'
import { authAvailable } from '../lib/auth'
import DynamicForm from '../components/DynamicForm'
import FormGate from '../components/FormGate'
import { REGISTRATION_FIELDS } from '../config/forms'
import { FEES, PAYMENT, feeTierAt, formatRs, isPlaceholder } from '../config/event'
import { MODULES } from '../config/modules'
import { displayName, getAuthClient, useSession } from '../lib/auth'
import { usePageTitle } from '../lib/usePageTitle'

const RATES = [FEES.perDelegate.earlyBird, FEES.perDelegate.regular] as const

/** Fee structure (side column, above Payment details). Shows the rates only — never a total. */
function FeeStructure() {
  const current = feeTierAt()
  return (
    <section aria-labelledby="fee-structure-title" className="panel rounded-3xl p-6 sm:p-7" data-testid="fee-structure">
      <h2 id="fee-structure-title" className="font-display text-xl font-semibold">Fee structure</h2>
      <dl className="mt-5 text-sm">
        <div className="flex items-baseline justify-between gap-4 border-b border-bone/10 pb-4">
          <dt className="font-semibold">Delegation Fee</dt>
          <dd className="font-display text-lg font-semibold">{formatRs(FEES.delegationFee)}</dd>
        </div>
        <div className="pt-4">
          <dt className="font-semibold">Per Delegate Fee</dt>
          <dd>
            <ul className="mt-3 space-y-3">
              {RATES.map((r) => (
                <li key={r.label} className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 ${r === current ? 'border-accent/50 bg-accent/[0.07]' : 'border-bone/10'}`}>
                  <span>
                    <span className="block font-display text-base font-semibold">{formatRs(r.price)} <span className="font-sans text-xs font-normal text-mist/70">per delegate</span></span>
                    <span className="block text-xs text-mist/70">{r.when}</span>
                  </span>
                  {r === current && <span className="label-mono shrink-0 rounded-full bg-crimson px-2.5 py-1 text-[0.5rem] text-bone">Current</span>}
                </li>
              ))}
            </ul>
          </dd>
        </div>
      </dl>
    </section>
  )
}

/** Early Bird / Regular cards, shown at the end of the form (rates only, no totals). */
function EarlyBirdCards() {
  const now = Date.now()
  const current = feeTierAt()
  return (
    <section aria-labelledby="fees-title">
      <h2 id="fees-title" className="label-mono text-[0.62rem] text-accent">Registration rates &amp; deadlines</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {RATES.map((t) => {
          const isEarly = t === FEES.perDelegate.earlyBird
          const ended = isEarly && now > new Date(FEES.perDelegate.earlyBird.until).getTime()
          const active = !ended && t === current
          return (
            <div
              key={t.label}
              data-testid={`fee-${isEarly ? 'early' : 'regular'}`}
              className={`relative flex h-full flex-col rounded-2xl border p-5 transition-colors ${
                active ? 'border-accent/60 bg-accent/[0.07] shadow-[0_0_40px_-12px_rgba(217,71,106,0.5)]' : 'border-bone/10 bg-charcoal/70'
              } ${ended ? 'opacity-55' : ''}`}
            >
              <div className="flex items-center justify-between gap-3">
                <p className="font-display text-base font-semibold">{t.label} registration</p>
                {active && <span className="label-mono rounded-full bg-crimson px-2.5 py-1 text-[0.5rem] text-bone">Current</span>}
                {ended && <span className="label-mono rounded-full bg-steel/60 px-2.5 py-1 text-[0.5rem] text-mist">Ended</span>}
              </div>
              <p className="mt-3 font-display text-3xl font-semibold tracking-tight">
                {formatRs(t.price)} <span className="font-sans text-sm font-normal text-mist/70">per delegate</span>
              </p>
              <p className="mt-2 text-sm text-mist/80">
                {isEarly ? <>Until <strong className="text-bone">{FEES.earlyBirdDeadlineLabel}</strong></> : <>After {FEES.earlyBirdDeadlineLabel} · final deadline <strong className="text-bone">{FEES.finalDeadlineLabel}</strong></>}
              </p>
            </div>
          )
        })}
      </div>
    </section>
  )
}

function AccountBar() {
  const { session } = useSession()
  if (!session) return null
  return (
    <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-mist/75" data-testid="account-bar">
      <span>Signed in as <strong className="text-bone">{displayName(session)}</strong>{session.user.email && displayName(session) !== session.user.email ? ` (${session.user.email})` : ''}</span>
      <button type="button" className="text-accent underline underline-offset-2" onClick={() => void getAuthClient().auth.signOut()}>Sign out</button>
    </div>
  )
}

function PaymentDetails() {
  const rows = [
    ['Payment method', PAYMENT.method],
    ['Account title', PAYMENT.accountTitle],
    ['Account number / IBAN', PAYMENT.accountNumber],
  ] as const
  return (
    <section aria-labelledby="payment-title" className="panel rounded-3xl p-6 sm:p-7">
      <h2 id="payment-title" className="font-display text-xl font-semibold">Payment details</h2>
      <dl className="mt-5 space-y-4 text-sm">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt className="label-mono text-[0.55rem] text-mist/50">{k}</dt>
            <dd className={`mt-1 break-words ${isPlaceholder(v) ? 'text-mist/55' : 'font-semibold'}`}>{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-5 border-t border-bone/10 pt-5">
        <p className="label-mono text-[0.55rem] text-mist/50">Payment instructions</p>
        <p className={`mt-1 whitespace-pre-line text-sm ${isPlaceholder(PAYMENT.instructions) ? 'text-mist/55' : 'text-mist/90'}`}>{PAYMENT.instructions}</p>
      </div>
    </section>
  )
}

/**
 * The registration page deliberately has NO 3D scene: it stays fast and
 * fully usable on any device, even where WebGL is unavailable.
 * It needs a signed-in account (the database enforces this too).
 */
export default function Register() {
  usePageTitle('Register')
  const { loading, session } = useSession()
  const location = useLocation()
  if (authAvailable && !loading && !session) {
    const next = encodeURIComponent(location.pathname + location.search)
    return <Navigate to={`/login?next=${next}`} replace />
  }
  if (loading) {
    return (
      <div className="grid min-h-dvh place-items-center">
        <p className="label-mono text-mist/60">Checking your account…</p>
      </div>
    )
  }
  return <RegisterForm />
}

function RegisterForm() {
  const [params] = useSearchParams()
  const preselect = useMemo(() => {
    const m = params.get('module')
    return m && MODULES.some((x) => x.slug === m) ? [m] : []
  }, [params])

  return (
    <div className="mx-auto max-w-7xl px-5 pb-24 pt-28 md:px-8 md:pt-36">
      <header className="max-w-3xl">
        <h1 className="font-display text-[clamp(2.3rem,6vw,4rem)] font-semibold leading-[1] tracking-tight">
          Register your <span className="text-accent">team</span>
        </h1>
        <p className="mt-4 text-mist/80">The team leader fills in this form for the whole team.</p>
        <AccountBar />
      </header>

      <div className="mt-10 grid gap-8 lg:grid-cols-12">
        <section aria-label="Registration form" className="panel rounded-3xl p-6 sm:p-9 lg:col-span-8">
          <FormGate kind="registration" label="registration">
            {(onClosed) => (
              <DynamicForm
                key={preselect.join()}
                kind="registration"
                fields={REGISTRATION_FIELDS}
                initialModules={preselect}
                onClosed={onClosed}
                submitLabel="Register Now"
                summary={() => <EarlyBirdCards />}
                success={{
                  title: 'Your team is in the multiverse',
                  body: 'Your team registration for Epsilon VII has been received. Keep your registration ID safe and share it with your team.',
                  idLabel: 'Team registration ID',
                  againLabel: 'Register another team',
                }}
              />
            )}
          </FormGate>
        </section>

        <aside className="space-y-6 lg:col-span-4">
          <FeeStructure />
          <PaymentDetails />
          <p className="rounded-2xl border border-bone/10 bg-void/40 p-5 text-sm text-mist/80" data-testid="queries-note">
            For registration-related queries, please contact the representatives listed on our{' '}
            <Link to="/contact" className="text-accent underline underline-offset-2">Contact page</Link>.
          </p>
          <p className="text-xs text-mist/50">
            Read the <Link to="/rules" className="text-accent underline">rules</Link> and the <Link to="/privacy" className="text-accent underline">privacy notice</Link> before registering.
          </p>
        </aside>
      </div>
    </div>
  )
}
