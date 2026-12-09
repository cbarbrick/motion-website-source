'use client'
import { useState } from 'react'

// Two steps: enter email -> enter the 6-digit code we emailed. No password.
interface Props {
  api?: string // base of the request/verify endpoints
  next?: string // where to go once signed in
  who?: string // how the note describes the account holder
}

export default function PartnerLoginForm({ api = '/api/affiliate/login', next = '/partners', who = 'a partner' }: Props) {
  const [step, setStep] = useState<'email' | 'code'>('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')

  const post = async (url: string, body: unknown) => {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
    return { ok: res.ok && !!data.ok, error: data.error }
  }

  const requestCode = async (resend = false) => {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
      setError('Enter a valid email address.')
      return
    }
    setBusy(true); setError(''); setNote('')
    try {
      const r = await post(`${api}/request`, { email })
      if (!r.ok) {
        setError(r.error || 'Something went wrong. Please try again.')
        return
      }
      setStep('code'); setCode('')
      if (resend) setNote('New code sent.')
    } catch {
      setError('Something went wrong. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const verify = async () => {
    if (code.length !== 6) {
      setError('Enter the 6-digit code from your email.')
      return
    }
    setBusy(true); setError(''); setNote('')
    try {
      const r = await post(`${api}/verify`, { email, code })
      if (!r.ok) {
        setError(r.error || 'That code is wrong or expired. Request a new one.')
        return
      }
      window.location.href = next
    } catch {
      setError('Something went wrong. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  if (step === 'email') {
    return (
      <form className="wform" onSubmit={(e) => { e.preventDefault(); requestCode() }} noValidate>
        <p className="partner-note">{who === 'a partner' ? 'Enter the email you applied with.' : 'Enter your work email.'} We&rsquo;ll send you a one-time code.</p>
        <div className="field">
          <label htmlFor="pl-email">Email</label>
          <input id="pl-email" type="email" autoComplete="email" placeholder="you@email.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <button className="btn btn-primary btn-lg partner-submit" type="submit" disabled={busy}>
          {busy ? 'Sending…' : 'Email me a code'}
        </button>
        {error && <p className="partner-err" role="alert">{error}</p>}
      </form>
    )
  }

  return (
    <form className="wform" onSubmit={(e) => { e.preventDefault(); verify() }} noValidate>
      <p className="partner-note">If <b>{email.trim()}</b> belongs to {who}, a 6-digit code is on its way. It expires in 10 minutes.</p>
      <div className="field">
        <label htmlFor="pl-code">Login code</label>
        <input
          id="pl-code"
          className="partner-code-input"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          placeholder="000000"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          autoFocus
        />
      </div>
      <button className="btn btn-primary btn-lg partner-submit" type="submit" disabled={busy}>
        {busy ? 'Checking…' : 'Sign in'}
      </button>
      {error && <p className="partner-err" role="alert">{error}</p>}
      {note && <p className="small">{note}</p>}
      <p className="small">
        <button type="button" className="partner-link" onClick={() => requestCode(true)} disabled={busy}>Send a new code</button>
        {' '}&middot;{' '}
        <button type="button" className="partner-link" onClick={() => { setStep('email'); setError(''); setNote('') }} disabled={busy}>Use a different email</button>
      </p>
    </form>
  )
}
