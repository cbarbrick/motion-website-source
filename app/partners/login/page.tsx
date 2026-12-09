import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import PartnerLoginForm from '@/components/PartnerLoginForm'
import { getSessionAffiliate } from '@/lib/affiliate-session'

// Partner sign-in: email one-time code, no password (affiliate program, Phase 6).
export const metadata: Metadata = {
  title: 'Partner sign in | MOTION',
  robots: { index: false, follow: false },
}
export const dynamic = 'force-dynamic'

export default async function PartnerLoginPage() {
  if (await getSessionAffiliate()) redirect('/partners')

  return (
    <section className="sec partner-sec partner-sec-top">
      <div className="wrap">
        <div className="partner-wrap narrow">
          <div className="sec-head">
            <div className="eyebrow"><span className="slash">/</span>Partner Portal</div>
            <h2>Sign in</h2>
          </div>
          <PartnerLoginForm />
          <p className="partner-alt">Not a partner yet? <a href="/partners/apply">Apply</a></p>
        </div>
      </div>
    </section>
  )
}
