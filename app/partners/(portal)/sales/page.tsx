import type { Metadata } from 'next'
import { requirePartner } from '@/lib/affiliate-session'
import { getPortalSummary, getPortalSales, loadPortalSettings } from '@/lib/affiliate-portal'
import { money, shortDate, statusLabel, kindLabel } from '@/lib/partner-format'

export const metadata: Metadata = { title: 'Sales' }
export const dynamic = 'force-dynamic'

export default async function SalesPage() {
  const me = await requirePartner()
  if (me.status !== 'approved') return null
  const contract = me.program_version === 'athlete_15_v1'
  const imported = me.program_version === 'bixgrow_v1'
  const settings = await loadPortalSettings()
  const [sum, sales] = await Promise.all([getPortalSummary(me, settings), getPortalSales(me.id as string, 100)])

  return (
    <div className="pp-page">
      <div className="pp-head">
        <div className="pp-kicker cyan">/ Sales</div>
        <h1>What you have earned</h1>
        <p>{contract ? "You earn a flat 15% of eligible Net Sales under your signed agreement. Completed months are batched for payment, with no minimum payout." : imported ? `Your existing ${sum.rate}% commission rate and imported sales history are preserved. Rejected or reversed sales are not payable.` : <>Sales stay pending for {settings.windows.pending_days} days (the return window), then clear for payout.</>}</p>
      </div>
      <div className="pp-stats four">
        <div className="pp-stat"><span>Sales this month</span><b>{money(sum.monthSales)}</b><i>{sum.monthOrders} orders</i></div>
        <div className="pp-stat"><span>Earned this month</span><b className="pp-cyan">{money(sum.monthEarned)}</b><i>{sum.rate}% on your sales</i></div>
        <div className="pp-stat"><span>{(contract || imported) ? "Awaiting payment" : "Pending"}</span><b>{money((contract || imported) ? sum.queued : sum.pending)}</b><i>{(contract || imported) ? "In a payment batch" : "In the return window"}</i></div>
        <div className="pp-stat"><span>Cleared</span><b>{money(sum.cleared)}</b><i>Ready for payout</i></div>
      </div>

      {!contract && !imported && <div className="pp-card">
        <div className="pp-tier">
          <div><b>{sum.tier.label} tier</b><span>{sum.rate}% commission</span></div>
          {sum.nextTier && <div className="right"><b>{sum.nextTier.label}</b><span>{sum.nextTier.rate}% at {money(sum.nextTier.min).replace('.00', '')} a month</span></div>}
        </div>
        <div className="pp-bar"><i style={{ width: `${sum.progressPct}%` }} /></div>
        <p className="pp-fine">{sum.nextTier ? <><b>{money(sum.toNext)} to go.</b> {money(sum.monthSales)} of {money(sum.nextTier.min).replace('.00', '')} this month.</> : 'You are at the top tier.'}</p>
      </div>}

      <div className="pp-card">
        <h2>All sales</h2>
        {sales.length === 0
          ? <p className="pp-empty">No sales yet. Share your link to get your first one.</p>
          : (
            <div className="pp-tablewrap">
              <table className="pp-table">
                <thead><tr><th>Date</th><th>Type</th><th>Sale</th><th>Rate</th><th>Status</th><th className="num">You earn</th></tr></thead>
                <tbody>
                  {sales.map((s) => (
                    <tr key={s.id}>
                      <td>{shortDate(s.date)}</td>
                      <td>{kindLabel(s.kind, s.isRenewal)}</td>
                      <td>{money(s.basis)}</td>
                      <td>{s.rate}%</td>
                      <td>{statusLabel(s.status)}</td>
                      <td className="num">{money(s.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        <p className="pp-fine">Customer names are never shown, to protect their privacy.</p>
      </div>
    </div>
  )
}
