import { redirect } from 'next/navigation'
import { requirePartner } from '@/lib/affiliate-session'
import { loadPortalSettings } from '@/lib/affiliate-portal'
import { resolveSaleRate } from '@/lib/affiliate-commissions'
import { SITE_URL } from '@/lib/affiliate-email'
import PartnerShell from '@/components/partner/PartnerShell'
import PartnerLogout from '@/components/PartnerLogout'
import { getAgreement } from '@/lib/athlete-contract-db'

// Signed-in partner portal. Approved partners get the app frame; applicants still in review see
// their status only.
export const dynamic = 'force-dynamic'

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const me = await requirePartner()
  if (me.program_version === 'athlete_15_v1' && (me.status !== 'approved' || !(await getAgreement(String(me.id)))?.activated_at)) redirect('/partners/agreement')
  const firstName = (me.first_name as string) || 'partner'

  if (me.status !== 'approved') {
    return (
      <section className="sec partner-sec partner-sec-top">
        <div className="wrap">
          <div className="partner-wrap">
            <div className="sec-head">
              <div className="eyebrow"><span className="slash">/</span>Partner Portal</div>
              <h2>Welcome, {firstName}</h2>
            </div>
            <div className="wform">
              <h3 className="partner-h3">{me.status === 'denied' ? 'Your application was not approved' : me.status === 'paused' ? 'Your account is paused' : 'Your application is in review'}</h3>
              <p className="partner-note">{me.status === 'denied' ? 'Your account retains its existing application decision. Contact info@motionbrand.com if you would like us to review it.' : me.status === 'paused'
                ? 'Your partner account is on hold, so your link and code are not earning right now. Write to info@motionbrand.com and we will sort it out.'
                : <>Our team reviews every application by hand. We&rsquo;ll email {me.email as string} as soon as there&rsquo;s a decision.</>}</p>
              <div className="partner-rows">
                <div className="partner-row"><span>{me.status === 'paused' ? 'Your code' : 'Requested code'}</span><b>{me.code as string}</b></div>
              </div>
            </div>
            <PartnerLogout />
          </div>
        </div>
      </section>
    )
  }

  const settings = await loadPortalSettings()
  const tier = settings.tiers.find((t) => t.key === me.tier) ?? settings.tiers[0]
  const rate = me.program_version === 'athlete_15_v1' ? 15 : resolveSaleRate({ tier: me.tier as string, custom_rate: me.custom_rate as number | null }, settings)
  return (
    <PartnerShell
      name={`${firstName} ${(me.last_name as string) || ''}`.trim()}
      code={me.code as string}
      tierLabel={me.program_version === 'athlete_15_v1' ? '15% affiliate' : me.program_version === 'bixgrow_v1' ? String(me.source_program) : tier.label}
      importedProgram={me.program_version === 'bixgrow_v1'}
      contractProgram={me.program_version === 'athlete_15_v1'}
      rate={rate}
      link={`${SITE_URL}/r/${me.code as string}`}
    >
      {children}
    </PartnerShell>
  )
}
