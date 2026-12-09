import Link from 'next/link'
import QRCode from 'qrcode'
import { getPortalSummary, getPortalSales, loadPortalSettings } from '@/lib/affiliate-portal'
import { getAgreement } from '@/lib/athlete-contract-db'
import { SITE_URL } from '@/lib/affiliate-email'
import { money, shortDate, statusLabel } from '@/lib/partner-format'
import ShareCard from './ShareCard'

export default async function ContractHome({ me }: { me: Record<string, unknown> }) {
  const settings = await loadPortalSettings()
  const [sum, sales, agreement] = await Promise.all([
    getPortalSummary(me, settings), getPortalSales(String(me.id), 5), getAgreement(String(me.id)),
  ])
  const code = String(me.code), link = `${SITE_URL}/r/${code}`
  const qrSvg = await QRCode.toString(link, { type: 'svg', margin: 1, color: { dark: '#04121c', light: '#ffffff' } })
  const termEnd = agreement?.partnership_end_at ? new Date(String(agreement.partnership_end_at)) : null
  const termEnded = agreement?.term_expired === true
  return <div className="pp-home">
    <div className="pp-head"><div className="pp-kicker cyan">/ Your affiliate dashboard</div><h1>Welcome, {String(me.first_name)}.</h1><p>Your link, sales, payments and agreement in one place.</p></div>
    {termEnded && <div className="pp-news"><b>Your partnership term has ended.</b><span>Your agreement defines any continuing commission period. Your sales and payment history remain available.</span></div>}
    <div className="pp-home-top">
      <ShareCard contractProgram code={code} link={link} customerPct={0} rate={15} qrSvg={qrSvg} />
      <div className="pp-stats">
        <div className="pp-stat"><span>Earned this month</span><b className="pp-cyan">{money(sum.monthEarned)}</b><i>15% of eligible Net Sales</i></div>
        <div className="pp-stat"><span>Orders this month</span><b>{sum.monthOrders}</b><i>{money(sum.monthSales)} in eligible sales</i></div>
        <div className="pp-stat"><span>Link clicks</span><b>{sum.monthClicks}</b><i>This month</i></div>
        <div className="pp-stat"><span>Awaiting payment</span><b>{money(sum.queued)}</b><i>{money(sum.cleared)} also cleared, not yet batched</i></div>
      </div>
    </div>
    <div className="pp-home-grid">
      <div className="pp-card"><h2>Your agreement</h2><p>Flat 15% commission. No minimum payout. Commission-only participation, with no automatic salary or rate increase.</p><p className="pp-fine">{termEnd ? `Current term ends ${shortDate(new Date(termEnd.getTime() - 1))}, ${new Date(termEnd.getTime() - 1).getUTCFullYear()} (UTC).` : 'Your commission-only term continues indefinitely.'}</p><Link className="btn btn-ghost pp-save" href="/partners/agreement">View agreement and signatures</Link></div>
      <div className="pp-card"><h2>Payments</h2><p>{money(sum.paidTotal)} paid to date.</p><p className="pp-fine">{me.w9_on_file ? 'Tax form on file.' : 'Contact MOTION to provide your required tax form securely.'} {me.payout_method && me.payout_email ? 'Payment details saved.' : 'Add your payment details in Settings.'}</p><Link className="btn btn-ghost pp-save" href="/partners/payouts">View payouts</Link></div>
      <div className="pp-card"><h2>Recent sales</h2>{sales.length === 0 && <p className="pp-empty">No attributed sales yet. Share your tracked link to get started.</p>}{sales.map(s => <div key={s.id} className="pp-line"><div><b>{shortDate(s.date)}</b><span>{statusLabel(s.status)}</span></div><b className="pp-cyan">{money(s.amount)}</b></div>)}<Link className="pp-more" href="/partners/sales">See all sales</Link></div>
    </div>
  </div>
}
