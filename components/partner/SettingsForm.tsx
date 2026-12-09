'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { showToast } from '@/components/Toast'

interface Props { importedProgram?: boolean; phone: string; instagram: string; tiktok: string; payoutMethod: string; payoutEmail: string }

export default function SettingsForm(initial: Props) {
  const router = useRouter()
  const [f, setF] = useState(initial)
  const [busy, setBusy] = useState(false)
  const set = (k: keyof Props) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((p) => ({ ...p, [k]: e.target.value }))

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      const res = await fetch('/api/affiliate/profile', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(f) })
      if (!res.ok) throw new Error()
      showToast('Saved')
      router.refresh()
    } catch {
      showToast('Could not save. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form data-clarity-mask="true" className="pp-card" onSubmit={save}>
      <div className="fgrid">
        <div className="field"><label htmlFor="ps-ig">Instagram</label><input id="ps-ig" type="text" placeholder="@handle" value={f.instagram} onChange={set('instagram')} /></div>
        <div className="field"><label htmlFor="ps-tt">TikTok</label><input id="ps-tt" type="text" placeholder="@handle" value={f.tiktok} onChange={set('tiktok')} /></div>
        <div className="field"><label htmlFor="ps-phone">Phone</label><input id="ps-phone" type="tel" autoComplete="tel" value={f.phone} onChange={set('phone')} /></div>
        <div className="field"><label htmlFor="ps-method">Payout method</label>
          <select id="ps-method" value={f.payoutMethod} onChange={set('payoutMethod')}>
            <option value="">Select</option>
            <option value="paypal">PayPal</option>
            <option value="bank">Bank transfer</option>
            {initial.importedProgram && <><option value="venmo">Venmo</option><option value="cashapp">Cash App</option></>}
          </select>
        </div>
        <div className="field full"><label htmlFor="ps-pay">{["venmo", "cashapp"].includes(f.payoutMethod) ? "Payment handle or email" : "Payout email"}</label>
          <input id="ps-pay" type={["venmo", "cashapp"].includes(f.payoutMethod) ? "text" : "email"} placeholder="Where we send your payouts" value={f.payoutEmail} onChange={set('payoutEmail')} />
        </div>
      </div>
      <button className="btn btn-primary pp-save" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
    </form>
  )
}
