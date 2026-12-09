import type { Metadata } from 'next'
import Link from 'next/link'
import { requireAdmin } from '@/lib/hq-session'
import { listFlags, FLAG_REASONS } from '@/lib/affiliate-fraud'
import { money, shortDate } from '@/lib/partner-format'
import { resolveFlagAction, runFraudScan } from '../../actions'

export const metadata: Metadata = { title: 'Fraud flags' }
export const dynamic = 'force-dynamic'

export default async function FlagsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  await requireAdmin('admin')
  const { show = 'open' } = await searchParams
  const status = show === 'cleared' || show === 'confirmed' ? show : 'open'
  const flags = await listFlags(status)
  return (
    <div className="pp-page">
      <div className="pp-head">
        <div className="pp-kicker cyan">/ Fraud flags</div>
        <h1>Orders worth a second look</h1>
        <p>A flag never punishes anyone on its own. While it is open, that order&rsquo;s commission will not clear. Clear it to release the money, or confirm it to reverse the commission.</p>
      </div>
      <div className="hq-row between">
        <div className="hq-tabs">
          {[['open', 'Open'], ['cleared', 'Cleared'], ['confirmed', 'Confirmed']].map(([v, l]) => <Link key={v} href={`/partners-hq/flags?show=${v}`} className={status === v ? 'active' : undefined}>{l}</Link>)}
        </div>
        <form action={runFraudScan}><button type="submit" className="btn btn-ghost">Run the pattern scan now</button></form>
      </div>
      <div className="pp-card">
        {flags.length === 0 ? <p className="pp-empty">{status === 'open' ? 'Nothing flagged.' : 'None.'}</p> : (
          <div className="pp-tablewrap"><table className="pp-table">
            <thead><tr><th>Raised</th><th>Partner</th><th>Why</th><th>Order</th><th>At stake</th><th>{status === 'open' ? 'Decision' : 'Handled by'}</th></tr></thead>
            <tbody>{flags.map((f) => {
              const pattern = (f.shopify_order_id as string).startsWith('scan:')
              return (
                <tr key={f.id as number}>
                  <td>{shortDate(f.created_at as string)}</td>
                  <td><Link href={`/partners-hq/partners/${f.affiliate_id}`}><b>{`${f.first_name ?? ''} ${f.last_name ?? ''}`.trim() || (f.code as string)}</b></Link> <span className="pp-muted">{f.code as string}</span></td>
                  <td className="wrap"><b style={{ color: '#fff' }}>{FLAG_REASONS[f.reason as string] ?? (f.reason as string)}</b><br />{f.detail as string}</td>
                  <td>{pattern ? 'Pattern' : (f.shopify_order_id as string)}</td>
                  <td>{pattern ? '-' : money(Number(f.at_stake))}</td>
                  <td>{status === 'open' ? (
                    <form action={resolveFlagAction} className="hq-inline">
                      <input type="hidden" name="id" value={String(f.id)} />
                      <button type="submit" name="outcome" value="cleared" className="btn btn-ghost">Clear</button>
                      <button type="submit" name="outcome" value="confirmed" className="btn btn-ghost hq-danger">{pattern ? 'Confirm' : 'Confirm and reverse'}</button>
                    </form>
                  ) : <span className="pp-muted">{(f.resolved_by as string) || '-'}{f.resolved_at ? `, ${shortDate(f.resolved_at as string)}` : ''}</span>}</td>
                </tr>
              )
            })}</tbody>
          </table></div>
        )}
        <p className="pp-fine">Checked on every order: the partner buying through their own link, and a buyer with the partner&rsquo;s last name. Checked daily: more than 30% of a partner&rsquo;s sales refunded, and ten or more sales in a day. Different emails and friends ordering cannot be detected automatically.</p>
      </div>
    </div>
  )
}
