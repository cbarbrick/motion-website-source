'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
export default function AgreementSignature({ hash, standard = false }: { hash: string; standard?: boolean }) {
  const router = useRouter()
  const [error, setError] = useState(''), [busy, setBusy] = useState(false)
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget); setBusy(true); setError('')
    try {
      const data = { hash, signature: f.get('signature'), agree: f.get('agree') === 'on', adult: f.get('adult') === 'on', electronicConsent: f.get('electronicConsent') === 'on', extensionConsent: f.get('extensionConsent') === 'on' }
      const r = await fetch('/api/affiliate/agreement', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }); const payload = await r.json()
      if (!r.ok) throw new Error(payload.error || 'Unable to sign. Please try again.')
      if (standard) router.push('/partners')
      router.refresh()
    } catch (e) { setError((e as Error).message); setBusy(false) }
  }
  return <form className="am-contract-form" onSubmit={submit}><h2>Sign your partnership agreement</h2><label className="check"><input type="checkbox" name="agree" required />{standard ? 'I have read and accept this standard affiliate agreement: 15% of eligible Net Sales, no minimum payout, no promised free products or required videos.' : 'I have read and agree to this completed agreement, Partnership details, Schedule A, and the extension addendum.'}</label><label className="check"><input type="checkbox" name="extensionConsent" required />{standard ? 'I agree to commission-only participation continuing indefinitely, with extensions as stated in the agreement. I retain my termination rights and earned commissions.' : 'I agree MOTION may extend commission-only participation any number of times, including indefinitely, with written notice. Fixed pay is not guaranteed. I retain my termination rights and earned commissions.'}</label><label className="check"><input type="checkbox" name="adult" required />I am at least 18, legally an adult, authorized to sign, and have disclosed applicable school, league, team, and sponsor restrictions.</label><label className="check"><input type="checkbox" name="electronicConsent" required />I consent to electronic records and signatures, can download and retain this agreement, and intend my typed name to be my signature.</label><label>Full legal name<input name="signature" required maxLength={120} autoComplete="name" /></label>{error && <p role="alert" className="am-error">{error}</p>}<button className="am-button" disabled={busy}>{busy ? 'Signing…' : standard ? 'Sign and activate my account' : 'Sign this agreement'}</button></form>
}
