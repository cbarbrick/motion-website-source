import type { Metadata } from 'next'
import Link from 'next/link'
import { requireAdmin } from '@/lib/hq-session'
import { scopeIds, inScope } from '@/lib/hq-admins'
import { listCommissions } from '@/lib/hq-data'
import { money, shortDate, statusLabel, kindLabel } from '@/lib/partner-format'
import { adjustLedger } from '../../actions'

export const metadata: Metadata = { title: 'Sales ledger' }
export const dynamic = 'force-dynamic'

const STATUSES = [['', 'Any status'], ['pending', 'Pending'], ['approved', 'Cleared'], ['paid', 'Paid'], ['reversed', 'Refunded / reversed'], ['void_inactive', 'Not earned']]

export default async function LedgerPage({ searchParams }: { searchParams: Promise<{ status?: string; partner?: string }> }) {
  const admin = await requireAdmin()
  const { status = '', partner = '' } = await searchParams
  const scope = await scopeIds(admin)
  const rows = await listCommissions(scope, { status, affiliateId: partner && inScope(scope, partner) ? partner : '', limit: 300 })
  const isAdmin = admin.role === 'admin'
  const back = `/partners-hq/ledger?status=${encodeURIComponent(status)}&partner=${encodeURIComponent(partner)}`
  return (
    <div className="pp-page">
      <div className="pp-head">
        <div className="pp-kicker cyan">/ Sales ledger</div>
        <h1>Every commission</h1>
        <p>One row per commission: the partner&rsquo;s own sale, plus a team row for each recruiter who earns on it. Newest {rows.length} shown.</p>
      </div>
      <div className="hq-row between">
        <form className="hq-inline" method="GET">
          {partner && <input type="hidden" name="partner" value={partner} />}
          <select name="status" defaultValue={status} aria-label="Status">{STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <button type="submit" className="btn btn-ghost">Filter</button>
          {partner && <Link href="/partners-hq/ledger" className="pp-more" style={{ marginTop: 0 }}>Show all partners</Link>}
        </form>
        {isAdmin && <a className="btn btn-ghost" href={`/api/hq/export?type=commissions&status=${encodeURIComponent(status)}`}>Export CSV</a>}
      </div>
      <div className="pp-card">
        {rows.length === 0 ? <p className="pp-empty">Nothing here.</p> : (
          <div className="pp-tablewrap"><table className="pp-table">
            <thead><tr><th>Date</th><th>Order</th><th>Partner</th><th>Type</th><th>Sale</th><th>Rate</th><th>Status</th><th>Commission</th>{isAdmin && <th>Correct</th>}</tr></thead>
            <tbody>{rows.map((r) => {
              const open = r.status === 'pending' || r.status === 'approved'
              return (
                <tr key={r.id as number}>
                  <td>{shortDate(r.created_at as string)}</td>
                  <td>{r.shopify_order_id as string}</td>
                  <td><Link href={`/partners-hq/partners/${r.affiliate_id}`}>{r.code as string}</Link></td>
                  <td>{kindLabel(r.kind as string, !!r.is_renewal)}</td>
                  <td>{money(Number(r.basis_amount))}</td>
                  <td>{Number(r.rate)}%</td>
                  <td>{statusLabel(r.status as string)}{r.adjust_note ? <><br /><span className="pp-muted">{r.adjust_note as string}</span></> : null}</td>
                  <td><b className="pp-cyan">{money(Number(r.amount))}</b></td>
                  {isAdmin && (
                    <td>{open ? (
                      <form action={adjustLedger} className="hq-inline">
                        <input type="hidden" name="id" value={String(r.id)} />
                        <input type="hidden" name="back" value={back} />
                        <input type="text" name="reason" placeholder="Reason" aria-label="Reason" required minLength={3} maxLength={300} style={{ width: 150 }} />
                        <input type="number" name="amount" step="0.01" min="0" placeholder="New $" aria-label="New amount" style={{ width: 90 }} />
                        <button type="submit" name="action" value="set" className="btn btn-ghost">Set</button>
                        <button type="submit" name="action" value="reverse" className="btn btn-ghost hq-danger">Reverse</button>
                      </form>
                    ) : <span className="pp-muted">Locked</span>}</td>
                  )}
                </tr>
              )
            })}</tbody>
          </table></div>
        )}
        {isAdmin && <p className="pp-fine">Only pending or cleared commissions can be changed, and a reason is required. Anything already paid is corrected on the next payout.</p>}
      </div>
    </div>
  )
}
