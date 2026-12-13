import { useState, type ReactNode } from 'react'
import { formatDeadline, useFormStatus } from '../lib/formStatus'
import type { SubmitKind } from '../lib/submit'

/**
 * Shows the form only while the database says it is open. This is for user
 * experience: the database ALSO refuses submissions outside the window.
 */
export default function FormGate({ kind, label, children }: { kind: SubmitKind; label: string; children: (onClosed: () => void) => ReactNode }) {
  const s = useFormStatus(kind)
  const [closedByServer, setClosedByServer] = useState(false)

  if (s.state === 'loading') return <p className="label-mono py-10 text-center text-mist/60" role="status">Checking whether {label} is open…</p>

  const notYet = s.state === 'ready' && !s.open && s.opens_at && new Date(s.opens_at) > new Date()
  if (closedByServer || (s.state === 'ready' && !s.open)) {
    return (
      <div className="py-10 text-center" role="status" data-testid="form-closed">
        <p className="label-mono text-accent">{notYet ? 'Not open yet' : 'Closed'}</p>
        <h3 className="mt-3 font-display text-2xl font-semibold md:text-3xl">
          {notYet ? `${label[0].toUpperCase() + label.slice(1)} opens soon` : `${label[0].toUpperCase() + label.slice(1)} is closed`}
        </h3>
        <p className="mx-auto mt-3 max-w-md text-mist/70">
          {notYet && s.state === 'ready' && s.opens_at
            ? `It opens on ${formatDeadline(s.opens_at)}.`
            : s.state === 'ready' && s.closes_at
              ? `The deadline was ${formatDeadline(s.closes_at)}. New submissions are no longer accepted.`
              : 'New submissions are not being accepted right now. Please contact the organisers if you have a question.'}
        </p>
      </div>
    )
  }
  return (
    <>
      {s.state === 'ready' && s.closes_at && (
        <p className="mb-6 rounded-xl border border-accent/30 bg-accent/[0.06] px-4 py-3 text-sm" data-testid="deadline">
          Deadline: <strong>{formatDeadline(s.closes_at)}</strong>. Submissions after this time are refused.
        </p>
      )}
      {children(() => setClosedByServer(true))}
    </>
  )
}
