'use client'

// Urus Giveaway consent/entry waiver. Shown before checkout when the cart has a subscription
// (headless Shopify checkout can't collect consent, so we capture it here first). Collects email,
// phone, and Instagram handle, plus a optional, unchecked marketing consent that the customer is entering the
// giveaway and grants I got MOTION LLC permission to contact them by email + SMS marketing.
//
// It opens on the `motion:giveaway-waiver-open` event (detail: { href }) dispatched by the cart's
// Checkout button. On submit it records consent to Klaviyo (email + phone + IG handle) and then
// continues to the Shopify checkout URL. It never HARD-blocks a purchase: "Continue without
// entering" proceeds to checkout without recording consent (keeps us clear of making marketing
// consent a condition of sale — see the legal note in the launch checklist).

import { useEffect, useState } from 'react'
import FormHoneypot from './FormHoneypot'
import { klServerEvent } from '@/lib/klaviyo'

const DONE_KEY = 'motion_giveaway_waiver'
// Dedicated Urus Giveaway list (kept separate from the main Subscribers list). Env override wins;
// falls back to the known list id so it works even before the Vercel env var is added.

export default function GiveawayWaiver() {
  const [open, setOpen] = useState(false)
  const [href, setHref] = useState<string | null>(null)
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [ig, setIg] = useState('')
  const [ack, setAck] = useState(false)
  const [busy, setBusy] = useState(false)
  const [company, setCompany] = useState('')
  const [err, setErr] = useState('')

  useEffect(() => {
    const openHandler = (ev: Event) => {
      try { const e = localStorage.getItem('motion_email'); if (e) setEmail(e) } catch {}
      const d = (ev as CustomEvent<{ href?: string }>).detail
      setHref(d?.href ?? null)
      setErr('')
      setOpen(true)
    }
    window.addEventListener('motion:giveaway-waiver-open', openHandler)
    return () => window.removeEventListener('motion:giveaway-waiver-open', openHandler)
  }, [])

  function proceed() {
    if (href) window.location.href = href
    else setOpen(false)
  }

  async function submit() {
    if (busy) return
    if (!ack) { proceed(); return }
    const em = email.trim()
    const ph = phone.trim()
    const handle = ig.trim().replace(/^@+/, '')
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { setErr('Enter a valid email.'); return }
    if (ph.replace(/\D/g, '').length < 10) { setErr('Enter a valid phone number.'); return }
    if (!handle) { setErr('Enter your Instagram handle.'); return }
    // Normalize the phone to E.164 (Klaviyo SMS requires it) — assume US if 10 digits.
    const digits = ph.replace(/\D/g, '')
    const e164 = ph.startsWith('+') ? '+' + digits
      : digits.length === 10 ? '+1' + digits
      : digits.length === 11 && digits[0] === '1' ? '+' + digits
      : '+' + digits
    if (ack) {
      // Server-side subscribe (private key) → works from localhost + prod, not ad-blocker-blocked,
      // The response must succeed before we confirm signup or continue.
      setBusy(true)
      try {
      const response = await fetch('/api/giveaway/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
        body: JSON.stringify({ email: em, phone: e164, emailConsent: true, smsConsent: true, company, source: "Giveaway checkout updates" }),
      })
      const result = await response.json()
      if (!response.ok || !result.ok) throw new Error(result.error || 'Unable to sign up. You can continue without marketing updates.')
      try { localStorage.setItem(DONE_KEY, '1'); localStorage.setItem('motion_email', em) } catch {}
      } catch (error) { setErr(error instanceof Error ? error.message : 'Unable to sign up.'); return } finally { setBusy(false) }
      // Optional marketing event; this is not an official giveaway entry.
      klServerEvent({
        event: 'Giveaway Waiver Accepted',
        email: em,
        properties: { instagram_handle: '@' + handle, giveaway: 'Urus 2026', source: 'waiver' },
        profile: { phone_number: e164, properties: { instagram_handle: '@' + handle, giveaway_2026: 'Urus' } },
      })
    }
    proceed()
  }

  if (!open) return null
  return (
    <div className="gwv-root" role="dialog" aria-modal="true" aria-labelledby="gwv-title">
      <div className="gwv-backdrop" onClick={proceed} />
      <div className="gwv-panel">
        <button className="gwv-close" aria-label="Close" onClick={proceed}>&times;</button>
        <p className="gwv-eye">/ Urus Giveaway</p>
        <h2 id="gwv-title" className="gwv-title">Stay in the loop</h2>
        <p className="gwv-sub">Optional giveaway updates by email and text. Marketing consent is not required to shop or enter. Follow the Official Rules to complete your entry.</p>

        <label className="gwv-label" htmlFor="gwv-email">Email</label>
        <input id="gwv-email" className="gwv-input" type="email" inputMode="email" autoComplete="email" placeholder="you@email.com" value={email} onChange={e => setEmail(e.target.value)} />

        <label className="gwv-label" htmlFor="gwv-phone">Phone</label>
        <input id="gwv-phone" className="gwv-input" type="tel" inputMode="tel" autoComplete="tel" placeholder="(555) 555-5555" value={phone} onChange={e => setPhone(e.target.value)} />

        <label className="gwv-label" htmlFor="gwv-ig">Instagram handle</label>
        <input id="gwv-ig" className="gwv-input" type="text" autoCapitalize="none" placeholder="@yourhandle" value={ig} onChange={e => setIg(e.target.value)} />

        <label className="gwv-ack">
          <input type="checkbox" checked={ack} onChange={e => setAck(e.target.checked)} />
          <span>By checking this optional box I agree to receive recurring automated marketing emails and text messages (cart reminders, offers, giveaway updates) from I got MOTION LLC at the email and phone number I provided, including messages sent by an autodialer. <b>Consent is not a condition of purchase.</b> Message frequency varies. Msg &amp; data rates may apply. Reply <b>STOP</b> to opt out or <b>HELP</b> for help. See our <a href="/terms-and-conditions" target="_blank" rel="noopener">Terms</a> and <a href="/privacy-policy" target="_blank" rel="noopener">Privacy Policy</a>. No purchase necessary to enter or win. See the <a href="/win/rules" target="_blank" rel="noopener">Official Rules</a>.</span>
        </label>

        {err && <p className="gwv-err" role="alert">{err}</p>}
        <FormHoneypot value={company} onChange={setCompany} />
        <button className="btn btn-primary gwv-go" onClick={submit} disabled={busy}>{busy ? "Saving…" : "Continue to checkout"}</button>
        <button className="gwv-skip" onClick={proceed}>Continue without marketing updates</button>
      </div>
    </div>
  )
}
