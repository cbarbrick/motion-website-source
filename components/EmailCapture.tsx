'use client'

import { useState } from 'react'
import FormHoneypot from './FormHoneypot'
import { showToast } from './Toast'
import { klIdentify, klTrack, klServerEvent, klSubscribeGiveaway } from '@/lib/klaviyo'
import { snapSignUp } from '@/lib/snap-pixel'
import { giveawayOn } from '@/lib/buybox-v2'

export default function EmailCapture() {
  const [busy, setBusy] = useState(false)
  const [company, setCompany] = useState('')
  const [err, setErr] = useState('')
  const [email, setEmail] = useState('')
  const gw = giveawayOn()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (!email) return

    // Giveaway email opt-in. Identify the email (client), record the signup onsite, and
    // mirror it server-side. A Klaviyo flow keyed on this metric can send giveaway
    // instructions and add them to the list.
    setErr('')
    setBusy(true)
    try {
      await klSubscribeGiveaway({ email, source: 'Homepage email capture', company })
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Unable to sign up. Try again later.')
      return
    } finally { setBusy(false) }
    klIdentify({ $email: email })
    const props = { Source: 'Homepage email capture', Offer: gw ? 'Urus Giveaway' : 'Black Friday pouch offers' }
    klTrack('Submitted Email Signup', props)
    klServerEvent({ event: 'Submitted Email Signup', email, properties: props })
    snapSignUp({ email, method: 'homepage_email_capture' })

    // Sync with the in-cart / popup capture so they don't re-ask for an email already given.
    try { localStorage.setItem('motion_email_captured', '1') } catch { /* ignore */ }
    window.dispatchEvent(new Event('motion:email-captured'))

    showToast("You're on the list. Check your inbox!")
    setEmail('')
  }

  return (
    <section className="sec capture">
      <div className="wrap">
        <div className="inner reveal">
          <div className="eyebrow center"><span className="slash">/</span>{gw ? 'Official Giveaway' : 'First Box Offer'}</div>
          <h2 style={{ marginTop: 14 }}>{gw ? 'Win a Lamborghini Urus' : 'Cyber Monday updates'}</h2>
          <p>{gw
            ? <>MOTION &times; SteveWillDoIt are giving away a custom $240K Urus. Drop your email for giveaway updates &amp; how to enter. No spam, ever.</>
            : <>Save <b>35% on one-time pouch orders</b> or <b>50% on your first subscription box</b>. Sign up for MOTION updates.</>}</p>
          <form className="cap-form" onSubmit={handleSubmit}>
            <input
              type="email"
              aria-label="Email address"
              maxLength={254}
              placeholder="your@email.com"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
            />
            <button type="submit" disabled={busy} className="btn btn-primary">{gw ? 'Count me in' : 'Get updates'}</button>
          <FormHoneypot value={company} onChange={setCompany} />
      <p className="form-disclosure">By signing up, you agree to marketing emails. Unsubscribe anytime. <a href="/privacy-policy">Privacy policy</a>.</p>
      {err && <p role="alert">{err}</p>}
    </form>
        </div>
      </div>
    </section>
  )
}
