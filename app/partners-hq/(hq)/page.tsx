import type { Metadata } from 'next'
import Link from 'next/link'
import { requireAdmin } from '@/lib/hq-session'
import { scopeIds } from '@/lib/hq-admins'
import { getOverview } from '@/lib/hq-data'
import { money } from '@/lib/partner-format'

export const metadata: Metadata = { title: 'Overview' }
export const dynamic = 'force-dynamic'

export default async function HqOverviewPage() {
  const admin = await requireAdmin()
  const o = await getOverview(await scopeIds(admin))
  return (
    <div className="pp-page">
      <div className="pp-head">
        <div className="pp-kicker cyan">/ Overview</div>
        <h1>{admin.role === 'admin' ? 'The program this month' : 'Your network this month'}</h1>
      </div>
      <div className="pp-stats four">
        <div className="pp-stat"><span>Partner revenue</span><b>{money(o.revenueMonth)}</b><i>Referred sales this month</i></div>
        <div className="pp-stat"><span>Commission</span><b className="pp-cyan">{money(o.commissionMonth)}</b><i>{o.commissionPct}% of that revenue</i></div>
        <div className="pp-stat"><span>Cleared, unpaid</span><b>{money(o.owedCleared)}</b><i>Ready for the next payout</i></div>
        <div className="pp-stat"><span>Pending</span><b>{money(o.owedPending)}</b><i>Still in the return window</i></div>
      </div>
      <div className="pp-stats four">
        <Link href="/partners-hq/applications" className="pp-stat"><span>Applications</span><b>{o.applications}</b><i>Waiting for a decision</i></Link>
        <Link href="/partners-hq/partners" className="pp-stat"><span>Active partners</span><b>{o.partners}</b><i>Approved</i></Link>
        {admin.role === 'admin' && <Link href="/partners-hq/flags" className="pp-stat"><span>Fraud flags</span><b>{o.openFlags}</b><i>Open, holding commission</i></Link>}
      </div>
      <div className="pp-card">
        <h2>Top partners this month</h2>
        {o.top.length === 0 ? <p className="pp-empty">No sales yet this month.</p> : (
          <div className="pp-tablewrap"><table className="pp-table">
            <thead><tr><th>Partner</th><th>Code</th><th>Sales</th><th className="num">Earned</th></tr></thead>
            <tbody>{o.top.map((t) => (
              <tr key={t.id}><td><Link href={`/partners-hq/partners/${t.id}`}>{t.name}</Link></td><td>{t.code}</td><td>{money(t.sales)}</td><td className="num">{money(t.earned)}</td></tr>
            ))}</tbody>
          </table></div>
        )}
      </div>
    </div>
  )
}
