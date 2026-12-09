import type { Metadata } from 'next'
import Link from 'next/link'
import { requirePartner } from '@/lib/affiliate-session'
import { getPortalSummary, getPortalPayouts, loadPortalSettings, nextPayoutDate } from '@/lib/affiliate-portal'
import { money, shortDate, monthLabel } from '@/lib/partner-format'

export const metadata: Metadata = { title: 'Payouts' }
export const dynamic = 'force-dynamic'

export default async function PayoutsPage() {
  const me = await requirePartner()
  if (me.status !== 'approved') return null
  const contract = me.program_version === 'athlete_15_v1'
  const imported = me.program_version === 'bixgrow_v1'
  const settings = await loadPortalSettings()
  const [sum, payouts] = await Promise.all([getPortalSummary(me, settings), getPortalPayouts(me.id as string)])
  const next = nextPayoutDate(settings.payout.day)
  const method = me.payout_method === 'paypal' ? 'PayPal' : me.payout_method === 'bank' ? 'Bank transfer' : me.payout_method === 'venmo' ? 'Venmo' : me.payout_method === 'cashapp' ? 'Cash App' : null

  return (
    <div className="pp-page">
      <div className="pp-head">
        <div className="pp-kicker cyan">/ Payouts</div>
        <h1>Getting paid</h1>
        <p>{contract ? "No minimum payout. Monthly earnings are due by the end of the following month. Final settlement is due within 45 days after the Commission Period ends, without delaying an earlier monthly deadline. Required tax and payment details must be on file." : imported ? "Your existing $25 minimum applies. Approved earnings remain unpaid until MOTION prepares and confirms your payment. Smaller balances carry forward. Review your payment details before requesting a payout." : <>Cleared earnings are paid on the {settings.payout.day}th of each month once they reach {money(settings.payout.min).replace('.00', '')}. Smaller balances roll over.</>}</p>
      </div>
      <div className="pp-stats four">
        <div className="pp-stat"><span>{(contract || imported) ? "Cleared" : "Next payout"}</span><b>{(contract || imported) ? money(sum.cleared) : shortDate(next)}</b><i>{(contract || imported) ? "Not yet batched" : `${money(sum.cleared)} cleared so far`}</i></div>
        <div className="pp-stat"><span>{(contract || imported) ? "Awaiting payment" : "Pending"}</span><b>{money((contract || imported) ? sum.queued : sum.pending)}</b><i>{(contract || imported) ? "Batched, not yet paid" : "In the return window"}</i></div>
        <div className="pp-stat"><span>Paid to date</span><b className="pp-cyan">{money(sum.paidTotal)}</b><i>All time</i></div>
      </div>
      <div className="pp-card">
        <h2>Payout details</h2>
        <div className="partner-rows">
          <div className="partner-row"><span>Method</span><b>{method ?? 'Not set'}</b></div>
          <div className="partner-row"><span>Send to</span><b>{(me.payout_email as string) || 'Not set'}</b></div>
          <div className="partner-row"><span>Tax form (W-9)</span><b>{me.w9_on_file ? 'On file' : imported ? 'Contact MOTION to confirm tax documentation' : 'Needed before your first payout'}</b></div>
        </div>
        <Link className="btn btn-ghost pp-save" href="/partners/settings">Update payout details</Link>
      </div>
      <div className="pp-card">
        <h2>History</h2>
        {payouts.length === 0
          ? <p className="pp-empty">No payouts yet.</p>
          : (
            <div className="pp-tablewrap">
              <table className="pp-table">
                <thead><tr><th>{contract ? "Batch month" : "Period"}</th><th>Status</th><th>Paid on</th><th className="num">Amount</th></tr></thead>
                <tbody>
                  {payouts.map((p) => (
                    <tr key={p.id}>
                      <td>{monthLabel(p.period)}</td>
                      <td>{p.status === 'paid' ? 'Paid' : 'Awaiting payment'}</td>
                      <td>{p.paidAt ? shortDate(p.paidAt) : '-'}</td>
                      <td className="num">{money(p.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
      </div>
    </div>
  )
}
