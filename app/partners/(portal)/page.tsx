import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import QRCode from 'qrcode'
import { requirePartner } from '@/lib/affiliate-session'
import { getPortalSummary, getPortalSales, loadPortalSettings } from '@/lib/affiliate-portal'
import { getBlueprintState } from '@/lib/partner-blueprint'
import { listAnnouncements } from '@/lib/hq-content'
import { SITE_URL } from '@/lib/affiliate-email'
import { money, shortDate, statusLabel, kindLabel } from '@/lib/partner-format'
import BixgrowHome from '@/components/partner/BixgrowHome'
import ContractHome from '@/components/partner/ContractHome'
import ShareCard from '@/components/partner/ShareCard'

// Portal home, "share first": the code + link lead, then this month's numbers, the partner
// shop, the next blueprint step and recent sales.
export const metadata: Metadata = { title: 'Home' }
export const dynamic = 'force-dynamic'

export default async function PartnerHome() {
  const me = await requirePartner()
  if (me.status !== 'approved') return null // the layout shows the in-review screen
  if (me.program_version === 'bixgrow_v1') return <BixgrowHome me={me} />
  if (me.program_version === 'athlete_15_v1') return <ContractHome me={me} />
  const settings = await loadPortalSettings()
  const [sum, sales, bp, news] = await Promise.all([getPortalSummary(me, settings), getPortalSales(me.id as string, 4), getBlueprintState(me), listAnnouncements(true).catch(() => [])])
  const code = me.code as string
  const link = `${SITE_URL}/r/${code}`
  const qrSvg = await QRCode.toString(link, { type: 'svg', margin: 1, color: { dark: '#04121c', light: '#ffffff' } })
  const current = bp.steps.find((s) => s.key === bp.currentKey)
  const price = settings.partner_price.per_can

  return (
    <div className="pp-home">
      {news.map((a) => (
        <div key={a.id} className="pp-news"><b>{a.title}</b>{a.body && <span>{a.body}</span>}</div>
      ))}
      <div className="pp-home-top">
        <ShareCard code={code} link={link} customerPct={settings.customer_discount.pct} rate={sum.rate} qrSvg={qrSvg} />
        <div className="pp-stats">
          <div className="pp-stat"><span>Earned</span><b className="pp-cyan">{money(sum.monthEarned)}</b><i>This month</i></div>
          <div className="pp-stat"><span>Orders</span><b>{sum.monthOrders}</b><i>This month</i></div>
          <div className="pp-stat"><span>Link clicks</span><b>{sum.monthClicks}</b><i>This month</i></div>
          {sum.nextTier
            ? <div className="pp-stat"><span>To {sum.nextTier.label}</span><b>{money(sum.toNext)}</b><i>Unlocks {sum.nextTier.rate}%</i></div>
            : <div className="pp-stat"><span>Tier</span><b>{sum.tier.label}</b><i>Top tier</i></div>}
        </div>
      </div>

      <div className="pp-home-grid">
        <Link href="/partners/shop" className="pp-card pp-promo">
          <div className="pp-kicker cyan">/ Partner shop</div>
          <div className="pp-promo-cans">
            <Image src="/bluerasp-pouch-v3.png" alt="" width={192} height={192} />
            <Image src="/mint-pouch-v3.png" alt="" width={192} height={192} />
            <Image src="/mango-pouch-v3.png" alt="" width={192} height={192} />
          </div>
          <h2>Stock up at {money(price).replace('.00', '')} a can</h2>
          <p>Your partner price on every flavor.</p>
          <span className="btn btn-primary">Open the shop</span>
        </Link>

        <Link href="/partners/blueprint" className="pp-card pp-promo">
          <div className="pp-kicker cyan">/ Blueprint{current ? `, step ${bp.steps.indexOf(current) + 1} of ${bp.steps.length}` : ''}</div>
          <h2>{current ? current.title : 'Blueprint complete'}</h2>
          <p>{current ? current.summary : 'Every step is done. Keep posting.'}</p>
          <div className="pp-bar"><i style={{ width: `${Math.round((bp.doneCount / bp.steps.length) * 100)}%` }} /></div>
          <p className="pp-fine">{bp.doneCount} of {bp.steps.length} steps done</p>
          <span className="btn btn-ghost">{current ? 'Continue the blueprint' : 'Review the blueprint'}</span>
        </Link>

        <div className="pp-card">
          <div className="pp-kicker cyan">/ Recent sales</div>
          {sales.length === 0 && <p className="pp-empty">No sales yet. Share your link to get your first one.</p>}
          {sales.map((s) => (
            <div key={s.id} className="pp-line">
              <div><b>{kindLabel(s.kind, s.isRenewal)}</b><span>{shortDate(s.date)} / {statusLabel(s.status)}</span></div>
              <b className="pp-cyan">+{money(s.amount)}</b>
            </div>
          ))}
          <Link href="/partners/sales" className="pp-more">See all sales</Link>
        </div>
      </div>
    </div>
  )
}
