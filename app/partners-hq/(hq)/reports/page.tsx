import type { Metadata } from 'next'
import Link from 'next/link'
import { requireAdmin } from '@/lib/hq-session'
import { scopeIds } from '@/lib/hq-admins'
import { getReport, reportRange, getReconciliation } from '@/lib/hq-data'
import { money } from '@/lib/partner-format'

export const metadata: Metadata = { title: 'Reports' }
export const dynamic = 'force-dynamic'

const RANGES = [['month', 'This month'], ['last', 'Last month'], ['90', 'Last 90 days'], ['all', 'All time']]

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ range?: string; check?: string }> }) {
  const admin = await requireAdmin()
  const { range: key = 'month', check } = await searchParams
  const range = reportRange(key)
  const rows = await getReport(await scopeIds(admin), range.start, range.end)
  const t = rows.reduce((a, r) => ({ sales: a.sales + r.sales, newSales: a.newSales + r.newSales, renewal: a.renewal + r.renewalSales, orders: a.orders + r.orders, comm: a.comm + r.commission + r.overrides, clicks: a.clicks + r.clicks }), { sales: 0, newSales: 0, renewal: 0, orders: 0, comm: 0, clicks: 0 })
  const isAdmin = admin.role === 'admin'
  const recon = isAdmin && check === '1' ? await getReconciliation() : null

  return (
    <div className="pp-page">
      <div className="pp-head">
        <div className="pp-kicker cyan">/ Reports</div>
        <h1>{range.label}</h1>
      </div>
      <div className="hq-row between">
        <div className="hq-tabs">{RANGES.map(([v, l]) => <Link key={v} href={`/partners-hq/reports?range=${v}`} className={key === v ? 'active' : undefined}>{l}</Link>)}</div>
        {isAdmin && <a className="btn btn-ghost" href={`/api/hq/export?type=report&range=${key}`}>Export CSV</a>}
      </div>
      <div className="pp-stats four">
        <div className="pp-stat"><span>Partner revenue</span><b>{money(t.sales)}</b><i>{t.orders} orders</i></div>
        <div className="pp-stat"><span>New customers</span><b>{money(t.newSales)}</b><i>{t.sales > 0 ? Math.round((t.newSales / t.sales) * 100) : 0}% of revenue</i></div>
        <div className="pp-stat"><span>Renewals</span><b>{money(t.renewal)}</b><i>Subscription repeat orders</i></div>
        <div className="pp-stat"><span>Commission cost</span><b className="pp-cyan">{money(t.comm)}</b><i>{t.sales > 0 ? Math.round((t.comm / t.sales) * 1000) / 10 : 0}% of revenue</i></div>
        <div className="pp-stat"><span>Link clicks</span><b>{t.clicks}</b><i>{t.clicks > 0 ? Math.round((t.orders / t.clicks) * 1000) / 10 : 0}% became orders</i></div>
      </div>
      <div className="pp-card">
        <h2>By partner</h2>
        {rows.length === 0 ? <p className="pp-empty">No partners yet.</p> : (
          <div className="pp-tablewrap"><table className="pp-table">
            <thead><tr><th>Partner</th><th>Sales</th><th>New</th><th>Renewals</th><th>Orders</th><th>Clicks</th><th>Conversion</th><th>Team overrides</th><th className="num">Commission</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.id}>
                <td><Link href={`/partners-hq/partners/${r.id}`}><b>{r.name}</b></Link> <span className="pp-muted">{r.code}</span></td>
                <td>{money(r.sales)}</td><td>{money(r.newSales)}</td><td>{money(r.renewalSales)}</td><td>{r.orders}</td><td>{r.clicks}</td><td>{r.conversion}%</td><td>{money(r.overrides)}</td>
                <td className="num">{money(r.commission)}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </div>

      {isAdmin && (
        <div className="pp-card">
          <div className="hq-row between"><h2>Check against Shopify</h2>{!recon && <Link className="btn btn-ghost" href={`/partners-hq/reports?range=${key}&check=1`}>Run the check</Link>}</div>
          <p className="pp-fine" style={{ marginTop: 0 }}>Compares how many times Shopify says each partner&rsquo;s code was used with how many first-time sales we credited them. The two are not expected to match exactly: a sale through a link uses no code, and a returning customer can use a code without the partner being credited. Look for partners whose code is used far more than we credit.</p>
          {recon && !recon.ready && <p className="pp-empty">Shopify Admin is not connected on this server, so Shopify&rsquo;s numbers cannot be read.</p>}
          {recon && recon.ready && (
            <div className="pp-tablewrap"><table className="pp-table">
              <thead><tr><th>Partner</th><th>Code uses in Shopify</th><th>Sales we credited</th><th className="num">Difference</th></tr></thead>
              <tbody>{recon.rows.map((r) => (
                <tr key={r.id}><td><b>{r.name}</b> <span className="pp-muted">{r.code}</span></td><td>{r.shopifyUses ?? 'No code found'}</td><td>{r.credited}</td>
                  <td className="num">{r.gap == null ? '-' : r.gap > 0 ? `+${r.gap} uncredited` : r.gap}</td></tr>
              ))}</tbody>
            </table></div>
          )}
        </div>
      )}
    </div>
  )
}
