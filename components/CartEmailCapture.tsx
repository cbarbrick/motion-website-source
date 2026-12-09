'use client'

import { useEffect, useState } from 'react'
import FormHoneypot from './FormHoneypot'
import { klIdentify, klTrack, klServerEvent, klSubscribeGiveaway } from '@/lib/klaviyo'
import { snapSignUp } from '@/lib/snap-pixel'
import { giveawayOn } from '@/lib/buybox-v2'

// In-cart email capture — a fallback for visitors who dismissed the welcome popup without
// entering their email. Same hook as the popup (the Urus giveaway).
// Hidden once an email has been captured ANYWHERE (popup, homepage capture, or here) via the
// shared `motion_email_captured` flag + the `motion:email-captured` event so all instances sync.
const FLAG = 'motion_email_captured'

export default function CartEmailCapture() {
  // Default to hidden so it never flashes before we read localStorage on the client.
  const [captured, setCaptured] = useState(true)
  const [busy, setBusy] = useState(false)
  const [company, setCompany] = useState('')
  const [email, setEmail] = useState('')
  const [err, setErr] = useState('')
  const [done, setDone] = useState(false)
  const gw = giveawayOn()

  useEffect(() => {
    const read = () => {
      try { setCaptured(!!localStorage.getItem(FLAG)) } catch { setCaptured(false) }
    }
    read()
    window.addEventListener('motion:email-captured', read)
    return () => window.removeEventListener('motion:email-captured', read)
  }, [])

  // Show the brief confirmation right after submit (takes priority over the hide-once-captured).
  if (done) {
    return (
      <div className="cart-cap cart-cap-done">
        <span className="cart-cap-slash">/</span> You&rsquo;re on the list. {gw ? 'Watch your inbox for how to enter.' : 'Watch your inbox for MOTION updates.'}
      </div>
    )
  }
  if (captured) return null

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    const v = email.trim()
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) { setErr('Enter a valid email'); return }
    setErr('')
    setBusy(true)
    try {
      await klSubscribeGiveaway({ email: v, source: 'Cart email capture', company })
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Unable to sign up. Try again later.')
      return
    } finally { setBusy(false) }
    klIdentify({ $email: v })
    const props = { Source: 'Cart email capture', Offer: gw ? 'Urus Giveaway' : 'Black Friday pouch offers' }
    klTrack('Submitted Email Signup', props)
    klServerEvent({ event: 'Submitted Email Signup', email: v, properties: props })
    snapSignUp({ email: v, method: 'cart_email_capture' })
    try { localStorage.setItem(FLAG, '1') } catch { /* ignore */ }
    window.dispatchEvent(new Event('motion:email-captured'))
    setDone(true)
  }

  return (
    <form className="cart-cap" onSubmit={submit}>
      <div className="cart-cap-eye"><span className="cart-cap-slash">/</span> {gw ? 'Official Urus Giveaway' : 'First Box Offer'}</div>
      <div className="cart-cap-title">{gw ? 'Win a Lamborghini Urus' : 'Cyber Monday updates'}</div>
      <div className="cart-cap-row">
        <input
          className="cart-cap-input"
          type="email"
          required
              aria-label="Email address"
              maxLength={254}
          placeholder="you@email.com"
          autoComplete="email"
          value={email}
          onChange={e => { setEmail(e.target.value); setErr('') }}
        />
        <button className="cart-cap-btn" type="submit" disabled={busy}>{gw ? 'Count me in' : 'Get updates'}</button>
      </div>
      {err && <div className="cart-cap-err" role="alert">{err}</div>}
    <FormHoneypot value={company} onChange={setCompany} />
      <p className="form-disclosure">By signing up, you agree to marketing emails. Unsubscribe anytime. <a href="/privacy-policy">Privacy policy</a>.</p>
    </form>
  )
}
