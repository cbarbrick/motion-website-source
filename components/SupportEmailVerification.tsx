'use client'

import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { fetchSupportJson } from '@/lib/support-client'

export default function SupportEmailVerification({ onVerified }: { onVerified?: () => void }) {
  const id = useId()
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [step, setStep] = useState<'email' | 'code'>('email')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [resendAt, setResendAt] = useState(0)
  const [canResend, setCanResend] = useState(false)
  const active = useRef<AbortController | null>(null)
  const pending = useRef(false)
  const codeInput = useRef<HTMLInputElement>(null)

  useEffect(() => () => { active.current?.abort() }, [])
  useEffect(() => {
    if (!resendAt) return
    const timer = setTimeout(() => setCanResend(true), Math.max(0, resendAt - Date.now()))
    return () => clearTimeout(timer)
  }, [resendAt])
  useEffect(() => {
    if (step === 'code' && !busy && !codeInput.current?.closest('dialog:not([open])')) codeInput.current?.focus()
  }, [step, busy])

  async function submit(event?: FormEvent, resend = false) {
    event?.preventDefault()
    if (pending.current || (resend && !canResend)) return
    pending.current = true
    const controller = new AbortController()
    active.current = controller
    const sending = step === 'email' || resend
    setBusy(true); setError(''); setNotice('')
    try {
      const { response, data: result } = await fetchSupportJson(`/api/support/auth/${sending ? 'request-code' : 'verify-code'}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store',
        body: JSON.stringify(sending ? { email: email.trim() } : { code: code.trim() }), signal: controller.signal,
      })
      if (controller.signal.aborted) return
      if (!response.ok || result.ok !== true) {
        if (sending && response.status === 429) {
          const wait = Number(response.headers.get('retry-after'))
          if (Number.isFinite(wait) && wait > 0) {
            setCanResend(false); setResendAt(Date.now() + Math.min(wait, 3600) * 1000)
          }
        }
        throw new Error(typeof result.error === 'string' ? result.error : 'Verification is temporarily unavailable. Please try again.')
      }
      if (sending) {
        setEmail(email.trim()); setCode(''); setStep('code'); setCanResend(false); setResendAt(Date.now() + 60_000)
        setNotice(`Check ${email.trim()} for your six-digit code. It expires in 10 minutes. Check spam if it doesn’t arrive.`)
      } else {
        window.dispatchEvent(new CustomEvent('motion:support-session-change', { detail: { source: id, signedIn: true } }))
        onVerified?.()
      }
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof Error ? e.message : 'Verification is temporarily unavailable.')
    } finally {
      if (!controller.signal.aborted) { active.current = null; pending.current = false; setBusy(false) }
    }
  }

  return <div className="support-email-verification" aria-busy={busy}>
    <form className="support-form" onSubmit={event => void submit(event)}>
      {step === 'email' ? <>
        <p className="support-note">Enter the email on your order, Shopify customer profile or giveaway signup. We’ll send a one-time code to confirm it’s you.</p>
        <label htmlFor={`${id}-email`}>Your email address</label>
        <input id={`${id}-email`} type="email" autoComplete="email" inputMode="email" maxLength={254} required value={email} onChange={event => setEmail(event.target.value)} disabled={busy} placeholder="you@example.com" />
      </> : <>
        <p className="support-note">Enter the code sent to <strong>{email}</strong>.</p>
        <label htmlFor={`${id}-code`}>Six-digit verification code</label>
        <input ref={codeInput} id={`${id}-code`} type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} minLength={6} required value={code} onChange={event => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} disabled={busy} />
      </>}
      {notice && <p className="support-feedback" role="status">{notice}</p>}
      {error && <p className="support-feedback support-feedback-error" role="alert">{error}</p>}
      <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Please wait…' : step === 'email' ? 'Email me a code' : 'Verify & continue'}</button>
      {step === 'code' && <div className="entry-tools">
        <button className="support-text-button" type="button" disabled={busy || !canResend} onClick={() => void submit(undefined, true)}>{canResend ? 'Send a new code' : 'Please wait before requesting another code'}</button>
        <button className="support-text-button" type="button" disabled={busy} onClick={() => { setStep('email'); setCode(''); setError(''); setNotice('') }}>Use a different email</button>
      </div>}
      <p className="support-note support-fine">No password or Shopify account needed. Your code is for verification only.</p>
    </form>
  </div>
}
