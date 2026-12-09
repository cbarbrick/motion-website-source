import type { Metadata } from 'next'
import { requirePartner } from '@/lib/affiliate-session'
import SettingsForm from '@/components/partner/SettingsForm'
import PartnerLogout from '@/components/PartnerLogout'

export const metadata: Metadata = { title: 'Settings' }
export const dynamic = 'force-dynamic'

export default async function SettingsPage() {
  const me = await requirePartner()
  if (me.status !== 'approved') return null
  const s = (v: unknown) => (typeof v === 'string' ? v : '')
  return (
    <div className="pp-page narrow">
      <div className="pp-head">
        <div className="pp-kicker cyan">/ Settings</div>
        <h1>Your details</h1>
      </div>
      <div className="pp-card">
        <div className="partner-rows">
          <div className="partner-row"><span>Name</span><b>{`${s(me.first_name)} ${s(me.last_name)}`.trim()}</b></div>
          <div className="partner-row"><span>Sign-in email</span><b>{s(me.email)}</b></div>
          <div className="partner-row"><span>Code</span><b>{s(me.code)}</b></div>
        </div>
        <p className="pp-fine">To change your name, email or code, write to info@motionbrand.com.</p>
      </div>
      <SettingsForm importedProgram={me.program_version === 'bixgrow_v1'} phone={s(me.phone)} instagram={s(me.instagram)} tiktok={s(me.tiktok)} payoutMethod={s(me.payout_method)} payoutEmail={s(me.payout_email)} />
      <PartnerLogout />
    </div>
  )
}
