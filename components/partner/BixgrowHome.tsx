import Link from 'next/link'
import QRCode from 'qrcode'
import { getPortalSummary, getPortalSales, loadPortalSettings } from '@/lib/affiliate-portal'
import { SITE_URL } from '@/lib/affiliate-email'
import { money, shortDate, statusLabel } from '@/lib/partner-format'
import ShareCard from './ShareCard'

export default async function BixgrowHome({ me }: { me: Record<string, unknown> }) {
  const settings = await loadPortalSettings()
  const [sum, sales] = await Promise.all([getPortalSummary(me, settings), getPortalSales(String(me.id), 5)])
  const code = String(me.code), link = `${SITE_URL}/r/${code}`
  const qrSvg = await QRCode.toString(link, { type: 'svg', margin: 1, color: { dark: '#04121c', light: '#ffffff' } })
  return <div className="pp-home">
    <div className="pp-head"><div className="pp-kicker cyan">/ Your affiliate dashboard</div><h1>Welcome, {String(me.first_name || 'partner')}.</h1><p>Your referral links, sales and payments in one place.</p></div>
    <div className="pp-home-top">
      <ShareCard importedProgram code={code} link={link} customerPct={0} rate={sum.rate} qrSvg={qrSvg} />
      <div className="pp-stats">
        <div className="pp-stat"><span>Earned this month</span><b className="pp-cyan">{money(sum.monthEarned)}</b><i>{sum.rate}% commission</i></div>
        <div className="pp-stat"><span>Orders this month</span><b>{sum.monthOrders}</b><i>{money(sum.monthSales)} in sales</i></div>
        <div className="pp-stat"><span>Cleared balance</span><b>{money(sum.cleared)}</b><i>Approved, not yet batched</i></div>
        <div className="pp-stat"><span>Awaiting payment</span><b>{money(sum.queued)}</b><i>Batched, not yet paid</i></div>
      </div>
    </div>
    <div className="pp-home-grid">
      <div className="pp-card"><h2>Your existing program</h2><p>{String(me.source_program)}. Your current commission is {sum.rate}%. Your referral identifier, customer relationships and recorded balance have been carried over from BixGrow.</p><p className="pp-fine">Your existing referral links continue to work. Share the full tracked link and disclose your affiliate relationship.</p><Link className="btn btn-ghost pp-save" href="/partners/links">View links and coupons</Link></div>
      <div className="pp-card"><h2>Payments</h2><p>{money(sum.paidTotal)} paid to date. Your existing $25 minimum payout applies.</p><p className="pp-fine">Payments are prepared by the MOTION team. Imported payment details remain saved; review them in Settings before requesting payment.</p><Link className="btn btn-ghost pp-save" href="/partners/payouts">View payouts</Link></div>
      <div className="pp-card"><h2>Recent sales</h2>{sales.length === 0 && <p className="pp-empty">No attributed sales yet.</p>}{sales.map(s => <div key={s.id} className="pp-line"><div><b>{shortDate(s.date)}</b><span>{statusLabel(s.status)}</span></div><b className="pp-cyan">{money(s.amount)}</b></div>)}<Link className="pp-more" href="/partners/sales">See all sales</Link></div>
    </div>
  </div>
}
