import { redirect } from 'next/navigation'
import PartnerLoginForm from '@/components/PartnerLoginForm'
import { getSessionAdmin } from '@/lib/hq-session'

export const dynamic = 'force-dynamic'

export default async function HqLoginPage() {
  if (await getSessionAdmin()) redirect('/partners-hq')
  return (
    <section className="sec partner-sec partner-sec-top">
      <div className="wrap">
        <div className="partner-wrap narrow">
          <div className="sec-head">
            <div className="eyebrow"><span className="slash">/</span>Partner HQ</div>
            <h2>Team sign in</h2>
          </div>
          <PartnerLoginForm api="/api/hq/login" next="/partners-hq" who="someone on the team" />
        </div>
      </div>
    </section>
  )
}
