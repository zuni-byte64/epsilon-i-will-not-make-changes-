import { useMemo, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import type { FieldDef } from '../config/forms'
import { MODULES } from '../config/modules'
import { emptyMember, emptyValue, validateField, validateForm, type FormErrors, type FormValues, type MemberValue } from '../lib/validation'
import { submitForm, type SubmitKind } from '../lib/submit'
import { sound } from '../lib/sound'
import ModuleGlyph from './ModuleGlyph'
import Turnstile, { type TurnstileHandle } from './Turnstile'
import { CAPTCHA_ENABLED } from '../lib/env'

const uuid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0
        return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16)
      })

interface Props {
  kind: SubmitKind
  fields: FieldDef[]
  submitLabel: string
  /** Optional block shown above the submit button (e.g. fee estimate). */
  summary?: (values: FormValues) => React.ReactNode
  success: { title: string; body: string; idLabel: string; againLabel: string }
  initialModules?: string[]
  onClosed?: () => void
}

type Status = 'idle' | 'submitting' | 'success'
const ERR = 'text-[#f2a65a]'

export default function DynamicForm({ kind, fields, submitLabel, success, initialModules = [], onClosed, summary }: Props) {
  const initial = useMemo<FormValues>(() => {
    const v: FormValues = {}
    for (const f of fields) v[f.name] = f.type === 'modules' ? initialModules : emptyValue(f)
    return v
  }, [fields, initialModules])

  const [values, setValues] = useState<FormValues>(initial)
  const [errors, setErrors] = useState<FormErrors>({})
  const [status, setStatus] = useState<Status>('idle')
  const [banner, setBanner] = useState<string | null>(null)
  const [resultId, setResultId] = useState('')
  const [copied, setCopied] = useState(false)
  const [captcha, setCaptcha] = useState('')
  // A token identifies ONE version of the data. Editing anything creates a new
  // token, so an edited form can never be "confirmed" by an earlier submission,
  // while retrying unchanged data (e.g. after a timeout) reuses it safely.
  const token = useRef(uuid())
  const startedAt = useRef(performance.now())
  const honeypot = useRef<HTMLInputElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const widget = useRef<TurnstileHandle>(null)
  const idPrefix = `${kind}-`

  const set = (name: string, value: FormValues[string]) => {
    token.current = uuid()
    setValues((v) => ({ ...v, [name]: value }))
    if (errors[name]) setErrors((e) => ({ ...e, [name]: '' }))
  }
  const blur = (f: FieldDef) => {
    const err = validateField(f, values[f.name])
    setErrors((e) => ({ ...e, [f.name]: err ?? '' }))
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (status === 'submitting') return // duplicate-click guard
    setBanner(null)
    const errs = validateForm(fields, values)
    setErrors(errs)
    const firstBad = fields.find((f) => errs[f.name])
    if (firstBad) {
      sound.play('error')
      setBanner('Please fix the highlighted fields.')
      formRef.current?.querySelector<HTMLElement>(`[data-field="${firstBad.name}"] input, [data-field="${firstBad.name}"] select, [data-field="${firstBad.name}"] textarea`)?.focus()
      return
    }
    if (CAPTCHA_ENABLED && !captcha) {
      setBanner('Please complete the security check above the submit button.')
      return
    }
    setStatus('submitting')
    const res = await submitForm(kind, fields, values, {
      clientToken: token.current,
      startedAt: startedAt.current,
      honeypot: honeypot.current?.value ?? '',
      turnstileToken: captcha,
    })
    widget.current?.reset() // CAPTCHA tokens are single-use
    if (res.ok) {
      sound.play('success')
      setResultId(res.id)
      // Don't keep participants' personal data in memory once it is saved.
      setValues(initial)
      setStatus('success')
      window.scrollTo({ top: (formRef.current?.getBoundingClientRect().top ?? 0) + window.scrollY - 120, behavior: 'smooth' })
      return
    }
    sound.play('error')
    setStatus('idle')
    if (res.code === 'CLOSED') onClosed?.()
    if (res.field) setErrors((er) => ({ ...er, [res.field!]: res.message }))
    setBanner(res.message)
  }

  function reset() {
    token.current = uuid()
    startedAt.current = performance.now()
    setValues(initial)
    setErrors({})
    setBanner(null)
    setResultId('')
    setCopied(false)
    setStatus('idle')
  }

  if (status === 'success') {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.96, filter: 'blur(10px)' }}
        animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
        transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
        className="relative overflow-hidden rounded-3xl p-4 text-center md:p-8"
        role="status"
        aria-live="polite"
      >
        <div aria-hidden className="absolute -top-24 left-1/2 h-48 w-48 -translate-x-1/2 rounded-full bg-accent/25 blur-3xl" />
        <div className="relative mx-auto mb-6 grid h-16 w-16 place-items-center rounded-full border border-accent/60 text-accent">
          <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2"><path d="M5 12.5l4.5 4.5L19 7" /></svg>
        </div>
        <h3 className="font-display text-2xl font-semibold md:text-3xl">{success.title}</h3>
        <p className="mx-auto mt-3 max-w-md text-mist/80">{success.body}</p>
        <p className="label-mono mt-8 text-mist/60">{success.idLabel}</p>
        <p className="mt-2 font-mono text-3xl font-medium tracking-[0.12em] text-accent md:text-4xl" data-testid="result-id">{resultId}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            className="btn-accent"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(resultId)
                setCopied(true)
              } catch {
                setCopied(false)
              }
            }}
          >
            {copied ? 'Copied ✓' : 'Copy ID'}
          </button>
          <button type="button" className="btn-ghost" onClick={reset}>
            {success.againLabel}
          </button>
        </div>
        <p className="mt-6 text-xs text-mist/50">Take a screenshot or note this ID — you may need it at the event.</p>
      </motion.div>
    )
  }

  const busy = status === 'submitting'
  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate aria-busy={busy} className="relative">
      {/* Honeypot — hidden from people and screen readers, irresistible to bots. */}
      <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label>
          Website
          <input ref={honeypot} type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" />
        </label>
      </div>

      <div className="grid grid-cols-1 gap-x-5 gap-y-6 md:grid-cols-2">
        {fields.map((f) => {
          const id = idPrefix + f.name
          const err = errors[f.name]
          const describedBy = [f.help ? `${id}-help` : '', err ? `${id}-err` : ''].filter(Boolean).join(' ') || undefined
          const span = f.span === 'full' || ['modules', 'members', 'textarea', 'consent'].includes(f.type) ? 'md:col-span-2' : ''
          const errEl = err && <p id={`${id}-err`} className={`mt-2 text-sm ${ERR}`}>{err}</p>

          if (f.type === 'consent') {
            return (
              <div key={f.name} className={span} data-field={f.name}>
                <div className="flex items-start gap-3 text-sm leading-relaxed text-mist">
                  <input
                    id={id}
                    name={f.name}
                    type="checkbox"
                    checked={values[f.name] === true}
                    onChange={(e) => set(f.name, e.target.checked)}
                    aria-invalid={Boolean(err)}
                    aria-describedby={describedBy}
                    className="mt-0.5 h-5 w-5 shrink-0 accent-[#9b1b3a]"
                  />
                  <label htmlFor={id}>
                    {f.label}{' '}
                    {f.linkHref && (
                      <Link to={f.linkHref} target="_blank" rel="noopener" className="text-accent underline underline-offset-2">
                        {f.linkText}
                      </Link>
                    )}
                    {f.labelAfter ? ` ${f.labelAfter}` : f.linkHref ? '.' : ''} {f.required && <span className="text-accent" aria-hidden>*</span>}
                  </label>
                </div>
                {errEl}
              </div>
            )
          }

          if (f.type === 'members') {
            const list = (values[f.name] as MemberValue[]) ?? []
            const min = f.minItems ?? 0
            const max = f.maxItems ?? 10
            return (
              <fieldset key={f.name} className={span} data-field={f.name} aria-describedby={describedBy}>
                <legend className="mb-1 text-sm font-semibold">
                  {f.label} {f.required && <span className="text-accent" aria-hidden>*</span>}
                </legend>
                {f.help && <p id={`${id}-help`} className="mb-3 text-xs text-mist/60">{f.help}</p>}
                <p className="label-mono mb-3 text-[0.6rem] text-accent" aria-live="polite">
                  Team size: {list.length + 1} (team leader + {list.length})
                </p>
                <ol className="space-y-3">
                  {list.map((m, i) => (
                    <li key={i} className="rounded-xl border border-bone/10 bg-void/40 p-3 sm:p-4" data-member={i}>
                      <div className="mb-3 flex items-center justify-between gap-3">
                        <span className="label-mono text-[0.6rem] text-mist/60">Member #{i + 2}</span>
                        <button
                          type="button"
                          disabled={list.length <= min}
                          onClick={() => set(f.name, list.filter((_, j) => j !== i))}
                          className="rounded-full border border-bone/15 px-3 py-1.5 text-xs text-mist hover:border-accent disabled:opacity-30"
                          aria-label={`Remove member ${i + 2}`}
                        >
                          Remove
                        </button>
                      </div>
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {(f.itemFields ?? []).map((sub) => {
                          const subId = `${id}-${i}-${sub.name}`
                          const update = (val: string) => set(f.name, list.map((x, j) => (j === i ? { ...x, [sub.name]: val } : x)))
                          const aria = `Member ${i + 2} ${sub.label}`
                          return sub.type === 'select' ? (
                            <select key={sub.name} id={subId} aria-label={aria} className="field-input !py-2.5" value={m[sub.name] ?? ''} onChange={(e) => update(e.target.value)}>
                              <option value="">{sub.placeholder ?? `${sub.label}…`}</option>
                              {sub.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                            </select>
                          ) : (
                            <input
                              key={sub.name}
                              id={subId}
                              aria-label={aria}
                              type={sub.type === 'email' ? 'email' : sub.type === 'tel' ? 'tel' : 'text'}
                              inputMode={sub.type === 'tel' ? 'tel' : sub.type === 'email' ? 'email' : undefined}
                              autoComplete="off"
                              placeholder={sub.placeholder ?? sub.label}
                              maxLength={sub.maxLength}
                              className="field-input !py-2.5"
                              value={m[sub.name] ?? ''}
                              onChange={(e) => update(e.target.value)}
                            />
                          )
                        })}
                      </div>
                    </li>
                  ))}
                </ol>
                <button
                  type="button"
                  disabled={list.length >= max}
                  onClick={() => set(f.name, [...list, emptyMember(f)])}
                  className="btn-ghost mt-3 !py-2 !text-xs disabled:opacity-40"
                >
                  + Add member {list.length >= max ? `(maximum ${max + 1} people)` : ''}
                </button>
                {errEl}
              </fieldset>
            )
          }

          if (f.type === 'modules') {
            const selected = (values[f.name] as string[]) ?? []
            const max = f.maxItems ?? MODULES.length
            const full = selected.length >= max
            return (
              <fieldset key={f.name} className={span} data-field={f.name} aria-describedby={describedBy}>
                <legend className="mb-3 text-sm font-semibold">
                  {f.label} {f.required && <span className="text-accent" aria-hidden>*</span>}
                  {f.help && <span id={`${id}-help`} className="ml-2 font-normal text-mist/60">{f.help}</span>}
                </legend>
                <p className="label-mono mb-3 text-[0.6rem] text-mist/60" aria-live="polite">{selected.length} / {max} selected</p>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {MODULES.map((m) => {
                    const on = selected.includes(m.slug)
                    const blocked = !on && full
                    return (
                      <label
                        key={m.slug}
                        className={`relative flex items-center gap-3 rounded-xl border p-3 transition-all ${blocked ? 'cursor-not-allowed opacity-40' : 'cursor-pointer'} ${
                          on ? 'border-accent bg-accent/[0.08]' : 'border-bone/10 bg-void/40 hover:border-bone/30'
                        } has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent`}
                      >
                        <input
                          type="checkbox"
                          name={f.name}
                          value={m.slug}
                          checked={on}
                          disabled={blocked}
                          className="sr-only"
                          onChange={() => {
                            sound.play('tick')
                            set(f.name, on ? selected.filter((s) => s !== m.slug) : [...selected, m.slug])
                          }}
                        />
                        <ModuleGlyph glyph={m.glyph} className={`h-9 w-9 shrink-0 ${on ? 'text-accent' : 'text-mist/60'}`} />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold">{m.name}</span>
                          <span className="label-mono block text-[0.55rem] text-mist/60">{m.discipline}</span>
                        </span>
                        <span aria-hidden className={`ml-auto grid h-5 w-5 shrink-0 place-items-center rounded-full border text-[0.6rem] ${on ? 'border-accent bg-crimson text-bone' : 'border-bone/25'}`}>
                          {on ? '✓' : ''}
                        </span>
                      </label>
                    )
                  })}
                </div>
                {errEl}
              </fieldset>
            )
          }

          const common = {
            id,
            name: f.name,
            value: values[f.name] as string,
            required: f.required,
            maxLength: f.maxLength,
            placeholder: f.placeholder,
            autoComplete: f.autoComplete,
            'aria-invalid': Boolean(err),
            'aria-describedby': describedBy,
            className: 'field-input',
            onBlur: () => blur(f),
          }
          return (
            <div key={f.name} className={span} data-field={f.name}>
              <label htmlFor={id} className="mb-2 block text-sm font-semibold">
                {f.label} {f.required ? <span className="text-accent" aria-hidden>*</span> : <span className="font-normal text-mist/50">(optional)</span>}
              </label>
              {f.type === 'textarea' ? (
                <textarea {...common} rows={4} onChange={(e) => set(f.name, e.target.value)} />
              ) : f.type === 'select' ? (
                <select {...common} onChange={(e) => set(f.name, e.target.value)}>
                  <option value="">{f.placeholder ?? 'Select…'}</option>
                  {f.options?.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
              ) : (
                <input {...common} type={f.type} inputMode={f.type === 'tel' ? 'tel' : f.type === 'email' ? 'email' : undefined} onChange={(e) => set(f.name, e.target.value)} />
              )}
              {f.help && <p id={`${id}-help`} className="mt-1.5 text-xs text-mist/55">{f.help}</p>}
              {errEl}
            </div>
          )
        })}
      </div>

      {CAPTCHA_ENABLED && (
        <div className="mt-8">
          <Turnstile ref={widget} action={kind} onToken={setCaptcha} />
        </div>
      )}

      <AnimatePresence>
        {banner && (
          <motion.p
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            role="alert"
            className="mt-6 rounded-xl border border-[#e8833a]/40 bg-[#e8833a]/10 px-4 py-3 text-sm text-[#f5c08a]"
          >
            {banner}
          </motion.p>
        )}
      </AnimatePresence>

      {summary && <div className="mt-8">{summary(values)}</div>}

      <div className="mt-6 flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-mist/50"><span className="text-accent">*</span> Required field</p>
        <button type="submit" className="btn-accent w-full justify-center disabled:opacity-60 sm:w-auto" disabled={busy} data-cursor="SEND">
          {busy ? (
            <>
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-bone/30 border-t-bone" aria-hidden />
              Submitting…
            </>
          ) : (
            <>
              {submitLabel}
              <span aria-hidden>→</span>
            </>
          )}
        </button>
      </div>
    </form>
  )
}
