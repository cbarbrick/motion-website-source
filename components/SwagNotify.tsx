'use client'

import { useState } from 'react'
import FormHoneypot from './FormHoneypot'
import { showToast } from './Toast'
import { klIdentify, klTrack, klServerEvent, klSubscribe } from '@/lib/klaviyo'
import { snapSignUp } from '@/lib/snap-pixel'

// Swag drop waitlist capture. On-message counterpart to EmailCapture (which is pouch/first-box
// specific). Subscribes the email to the same Klaviyo list so a "Swag drop" flow can notify them.
export default function SwagNotify({ productName }: { productName?: string } = {}) {
  const [busy, setBusy] = useState(false)
  const [company, setCompany] = useState('')
  const [err, setErr] = useState('')
  const [email, setEmail] = useState('')
  const [done, setDone] = useState(false)
  const source = productName ? `Merch preorder: ${productName}` : 'Swag waitlist'

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    const v = email.trim()
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) return

    setErr('')
    setBusy(true)
    try {
      await klSubscribe({ email: v, source, company })
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Unable to sign up. Try again later.')
      return
    } finally { setBusy(false) }
    klIdentify({ $email: v })
    const props = { Source: source, Interest: productName || 'Merch/Swag drop' }
    klTrack('Submitted Email Signup', props)
    klServerEvent({ event: 'Submitted Email Signup', email: v, properties: props })
    snapSignUp({ email: v, method: 'swag_waitlist' })

    setDone(true)
    setEmail('')
    showToast(productName ? 'You’re on the list. Watch your email for preorder updates.' : 'You’re on the list. We’ll tell you when it drops.')
  }

  if (done) {
    return (
      <div className="swag-notify-done" role="status">
        <span className="slash">/</span> {productName ? `You’re on the list for ${productName}. Watch your email for preorder updates.` : 'You’re on the list. We’ll email you when swag drops.'}
      </div>
    )
  }

  return (
    <form className="cap-form" onSubmit={submit}>
      <input
        type="email"
        aria-label="Email address"
        maxLength={254}
        placeholder="you@email.com"
        autoComplete="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        required
      />
      <button type="submit" disabled={busy} className="btn btn-primary">Notify me</button>
    <FormHoneypot value={company} onChange={setCompany} />
      <p className="form-disclosure">By signing up, you agree to marketing emails. Unsubscribe anytime. <a href="/privacy-policy">Privacy policy</a>.</p>
      {err && <p role="alert">{err}</p>}
    </form>
  )
}
