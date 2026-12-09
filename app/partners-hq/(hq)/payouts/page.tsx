import type { Metadata } from 'next'
import Link from 'next/link'
import { requireAdmin } from '@/lib/hq-session'
import { listPayouts, listBalances, loadHqSettings } from '@/lib/hq-data'
import { sql } from '@/lib/affiliate-db'
import { money, shortDate, monthLabel } from '@/lib/partner-format'
import { runPayoutBatch, markPaid } from '../../actions'

export const metadata: Metadata = { title: 'Payouts' }
export const dynamic = 'force-dynamic'

export default async function HqPayoutsPage() {
  await requireAdmin('admin')
  const settings = await loadHqSettings()
  const [toPay, paid, balances] = await Promise.all([listPayouts('pending'), listPayouts('paid'), listBalances(settings.payout.min)])
  const reviews = sql ? await sql`SELECT r.*, a.email FROM affiliate_refund_reviews r JOIN affiliates a ON a.id = r.affiliate_id WHERE r.status = 'open' ORDER BY r.created_at` : []
  const ready = balances.filter((b) => !b.hold)
  const held = balances.filter((b) => b.hold)
  const name = (r: Record<string, unknown>) => `${r.first_name ?? ''} ${r.last_name ?? ''}`.trim() || (r.code as string)
  return (
    <div className="pp-page">
      <div className="pp-head">
        <div className="pp-kicker cyan">/ Payouts</div>
        <h1>Paying partners</h1>
        <p>Imported BixGrow balances retain their $25 minimum and are batched manually with the button below. Review tax and payment details, send each payment using its saved method, and only then mark it paid. Building a batch does not send money.</p>
      </div>
      <div className="pp-card"><h2>Contract program: flat 15%, no minimum</h2><p>Contract batches build daily for completed calendar months. Pay by the last day of the following month; final settlement is due within 45 days after the Commission Period ends. The earlier deadline controls. Confirm the current amount immediately before transferring funds.</p>{reviews.map(r => <p key={String(r.refund_id) + String(r.commission_id)} role="status">Refund {String(r.refund_id)}: {String(r.email)}, {money(Number(r.amount))}. {String(r.reason)}</p>)}</div>
      <div className="pp-stats four">
        <div className="pp-stat"><span>To pay now</span><b className="pp-cyan">{money(toPay.reduce((a, r) => a + Number(r.amount), 0))}</b><i>{toPay.length} in the batch</i></div>
        <div className="pp-stat"><span>Cleared, not batched</span><b>{money(ready.reduce((a, b) => a + b.due, 0))}</b><i>{ready.length} ready</i></div>
        <div className="pp-stat"><span>Held</span><b>{money(held.reduce((a, b) => a + b.due, 0))}</b><i>{held.length} need something</i></div>
      </div>

      <div className="pp-card">
        <div className="hq-row between">
          <h2>Batch to pay</h2>
          <div className="hq-row">
            <a className="btn btn-ghost" href="/api/hq/export?type=payouts&status=pending">Export CSV</a>
            <form action={runPayoutBatch}><button type="submit" className="btn btn-ghost">Build the batch now</button></form>
          </div>
        </div>
        {toPay.length === 0 ? <p className="pp-empty">Nothing waiting to be paid.</p> : (
          <div className="pp-tablewrap"><table className="pp-table">
            <thead><tr><th>Partner</th><th>Period</th><th>Send to</th><th>Amount</th><th>Mark as paid</th></tr></thead>
            <tbody>{toPay.map((r) => (
              <tr key={r.id as number}>
                <td><Link href={`/partners-hq/partners/${r.affiliate_id}`}><b>{name(r)}</b></Link> <span className="pp-muted">{r.code as string}</span></td>
                <td>{monthLabel(r.period as string)}</td>
                <td>{({ paypal: 'PayPal', bank: 'Bank transfer', venmo: 'Venmo', cashapp: 'Cash App' } as Record<string, string>)[String(r.payout_method)] || 'Payment method missing'}<br /><span className="pp-muted">{(r.payout_email as string) || 'no address'}</span></td>
                <td><b>{money(Number(r.amount))}</b></td>
                <td>
                  <form action={markPaid} className="hq-inline">
                    <input type="hidden" name="id" value={String(r.id)} />
                    <input type="text" name="note" placeholder="Reference (optional)" aria-label="Payment reference" maxLength={300} />
                    <button type="submit" className="btn btn-primary">Paid</button>
                  </form>
                </td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </div>

      <div className="pp-card">
        <h2>Cleared balances</h2>
        {balances.length === 0 ? <p className="pp-empty">No cleared commission is waiting.</p> : (
          <div className="pp-tablewrap"><table className="pp-table">
            <thead><tr><th>Partner</th><th>Status</th><th className="num">Cleared</th></tr></thead>
            <tbody>{balances.map((b) => (
              <tr key={b.id}>
                <td><Link href={`/partners-hq/partners/${b.id}`}><b>{b.name}</b></Link> <span className="pp-muted">{b.code}</span></td>
                <td>{b.hold ? <span className="hq-badge warn">{b.hold}</span> : <span className="hq-badge on">Ready for the next batch</span>}</td>
                <td className="num">{money(b.due)}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
        <p className="pp-fine">Nothing is batched for a partner without a W-9 on file and payout details. Their balance waits and is picked up by the first batch after both are in.</p>
      </div>

      <div className="pp-card">
        <div className="hq-row between"><h2>Paid</h2><a className="btn btn-ghost" href="/api/hq/export?type=payouts&status=paid">Export CSV</a></div>
        {paid.length === 0 ? <p className="pp-empty">No payouts made yet.</p> : (
          <div className="pp-tablewrap"><table className="pp-table">
            <thead><tr><th>Partner</th><th>Period</th><th>Paid on</th><th>By</th><th>Reference</th><th className="num">Amount</th></tr></thead>
            <tbody>{paid.map((r) => (
              <tr key={r.id as number}><td><b>{name(r)}</b> <span className="pp-muted">{r.code as string}</span></td><td>{monthLabel(r.period as string)}</td><td>{r.paid_at ? shortDate(r.paid_at as string) : '-'}</td><td>{(r.paid_by as string) || '-'}</td><td className="wrap">{(r.note as string) || '-'}</td><td className="num">{money(Number(r.amount))}</td></tr>
            ))}</tbody>
          </table></div>
        )}
      </div>
    </div>
  )
}
