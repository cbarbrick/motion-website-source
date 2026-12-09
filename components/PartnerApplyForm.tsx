'use client'
import { useRef, useState } from 'react'
import { STANDARD_VERSION, STANDARD_TERMS } from '@/lib/standard-affiliate-terms'
import { PARTNERSHIP_DOCUMENT, PARTNERSHIP_ACKNOWLEDGMENT_TEXT } from '@/lib/partnership-acknowledgment'
import PartnershipAgreementDocument from '@/components/PartnershipAgreementDocument'

export default function PartnerApplyForm({ refCode = '', recruiterName = '' }: { refCode?: string; recruiterName?: string }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const [partnershipAcknowledged, setPartnershipAcknowledged] = useState(false)
  const result = useRef<HTMLDivElement>(null)
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    if (!form.reportValidity()) return
    const data = new FormData(form)
    const body: Record<string, unknown> = Object.fromEntries(data.entries())
    for (const key of ['agree', 'adult', 'electronicConsent', 'extensionConsent', 'partnershipAcknowledged']) body[key] = data.get(key) === 'on'
    body.partnershipDocumentVersion = PARTNERSHIP_DOCUMENT.version
    body.partnershipDocumentHash = PARTNERSHIP_DOCUMENT.sha256
    body.applicationVersion = STANDARD_VERSION
    body.ref = refCode
    setBusy(true); setError('')
    try {
      const response = await fetch('/api/affiliate/apply', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const payload = await response.json()
      if (!response.ok || !payload.ok) throw new Error(payload.error || 'Unable to submit. Please try again.')
      setDone(true)
      requestAnimationFrame(() => result.current?.focus())
    } catch (e) { setError((e as Error).message) }
    finally { setBusy(false) }
  }
  if (done) return <div ref={result} className="am-success" tabIndex={-1} role="status"><span className="am-kicker">YOU’RE APPROVED</span><h3>You made your move.</h3><p>Sign in with the email you just used and enter your one-time code. This verifies your email and activates the standard agreement you signed.</p><p>No team review is needed. Your dashboard will show your tracked link, sales and payments.</p><a className="am-button" href="/partners/login">Verify email and open dashboard</a></div>
  return <form className="am-form" data-clarity-mask="true" onSubmit={submit}>
    {recruiterName && <p>Invited by {recruiterName}. Recruiting does not change your 15% terms.</p>}
    <fieldset><legend><span>01</span> Introduce yourself</legend><div className="am-fields">
      <label>Legal first name<input name="firstName" autoComplete="given-name" maxLength={60} required /></label>
      <label>Legal last name<input name="lastName" autoComplete="family-name" maxLength={60} required /></label>
      <label>Email address<input name="email" type="email" autoComplete="email" maxLength={160} required placeholder="you@example.com" /></label>
      <label>Phone <small>Optional</small><input name="phone" type="tel" autoComplete="tel" maxLength={30} /></label>
    </div></fieldset>
    <fieldset><legend><span>02</span> Show us your world</legend><p className="am-help">Add at least one social account. Tell us what makes MOTION a fit for you.</p><div className="am-fields">
      <label>Instagram<input name="instagram" placeholder="@yourname" maxLength={60} /></label>
      <label>TikTok<input name="tiktok" placeholder="@yourname" maxLength={60} /></label>
      <label>Audience size <small>Optional</small><select name="audience" defaultValue=""><option value="">Select a range</option>{['Under 1K', '1K - 10K', '10K - 50K', '50K - 250K', '250K+'].map(x => <option key={x}>{x}</option>)}</select></label>
      <label>Preferred referral code<input name="code" placeholder="YOURNAME" autoCapitalize="characters" pattern="[A-Za-z0-9]{3,20}" title="3 to 20 letters or numbers" maxLength={20} required /><small>For tracking. It does not promise a discount.</small></label>
      <label className="am-wide">Your story<textarea name="about" maxLength={1000} rows={4} placeholder="What do you create? Who’s your audience? Why MOTION?" /></label>
    </div></fieldset>
    <fieldset id="partnership-document"><legend><span>03</span> Read & acknowledge the contract</legend>
      <PartnershipAgreementDocument />
      <label className="am-check"><input type="checkbox" name="partnershipAcknowledged" required checked={partnershipAcknowledged} onChange={event => setPartnershipAcknowledged(event.target.checked)} /><span>{PARTNERSHIP_ACKNOWLEDGMENT_TEXT}</span></label>
    </fieldset>
    <fieldset><legend><span>04</span> Sign your standard affiliate agreement</legend>
      <details className="am-terms"><summary>Read the complete standard affiliate agreement</summary><pre style={{ whiteSpace: 'pre-wrap', font: 'inherit' }}>{STANDARD_TERMS}</pre></details>
      <p className="am-help">Read and save the <a href="/affiliates/terms" target="_blank" rel="noreferrer">standard affiliate agreement</a>. Sign below, then verify your email to activate. No individual review, custom video brief or MOTION countersignature is needed.</p>
      <label className="am-check"><input type="checkbox" name="adult" required /><span>I am at least 18, legally an adult where I live, and authorized to enter this agreement.</span></label>
      <label className="am-check"><input type="checkbox" name="agree" required /><span>I have read and accept the standard affiliate agreement, including 15% of eligible Net Sales and no minimum payout. I will make honest endorsements, disclose commissions, and follow approved claims.</span></label>
      <label className="am-check"><input type="checkbox" name="extensionConsent" required /><span>I agree to commission-only participation continuing indefinitely. No salary, free products or required videos are promised. Any stated commission-only period may be extended as described in the agreement. I retain my termination rights and earned commissions.</span></label>
      <label className="am-check"><input type="checkbox" name="electronicConsent" required /><span>I consent to electronic records and signatures as described in section 11, can save or print these terms, and intend my typed full legal name to sign this agreement.</span></label>
      <label className="am-signature">Full legal name as signature<input name="signature" autoComplete="name" maxLength={120} required placeholder="Type your full legal name" /></label>
    </fieldset>
    <div className="am-honeypot" aria-hidden="true"><label>Company<input name="company" tabIndex={-1} autoComplete="off" /></label></div>
    {error && <p className="am-error" role="alert">{error}</p>}
    <button className="am-button am-submit" type="submit" disabled={busy || !partnershipAcknowledged} aria-describedby={!partnershipAcknowledged ? 'partnership-ack-help' : undefined}>{busy ? 'Submitting…' : 'Join Team MOTION'}</button>
    {!partnershipAcknowledged && <p className="am-help" id="partnership-ack-help">Acknowledge the Athlete Partnership Agreement PDF in step 3 to continue.</p>}
    <p className="am-help">Free to join. No purchase required. Your details are handled under our <a href="/privacy-policy">privacy policy</a>. This form does not subscribe you to marketing.</p>
  </form>
}
