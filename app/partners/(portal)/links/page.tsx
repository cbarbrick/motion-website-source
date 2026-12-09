import { sql } from '@/lib/affiliate-db'
import type { Metadata } from 'next'
import QRCode from 'qrcode'
import { requirePartner } from '@/lib/affiliate-session'
import { loadPortalSettings } from '@/lib/affiliate-portal'
import { SITE_URL } from '@/lib/affiliate-email'
import CopyField from '@/components/partner/CopyField'

export const metadata: Metadata = { title: 'Links and code' }
export const dynamic = 'force-dynamic'

export default async function LinksPage() {
  const me = await requirePartner()
  if (me.status !== 'approved') return null
  const contract = me.program_version === 'athlete_15_v1'
  const imported = me.program_version === 'bixgrow_v1'
  const aliases = imported && sql ? await sql`SELECT code FROM affiliate_code_aliases WHERE affiliate_id = ${String(me.id)} ORDER BY code` : []
  const settings = await loadPortalSettings()
  const code = me.code as string
  const strip = (u: string) => u.replace(/^https?:\/\/(www\.)?/, '')
  const link = `${SITE_URL}/r/${code}`
  const shopLink = `${SITE_URL}/r/${code}?to=/shop`
  const recruit = `${SITE_URL}/partners/apply?ref=${code}`
  const qrSvg = await QRCode.toString(link, { type: 'svg', margin: 1, color: { dark: '#04121c', light: '#ffffff' } })

  return (
    <div className="pp-page">
      <div className="pp-head">
        <div className="pp-kicker cyan">/ Links and code</div>
        <h1>Everything you share</h1>
        <p>Your tracked link can credit eligible purchases for 30 days after a click, subject to your agreement and the commission period.</p>
      </div>
      <div className="pp-two">
        <div className="pp-card">
          <h2>For customers</h2>
          <CopyField label={(contract || imported) ? "Affiliate identifier" : "Code"} value={code} />
          {aliases.map(a => <CopyField key={String(a.code)} label="Existing coupon" value={String(a.code)} />)}
          <CopyField label="Link" value={link} display={strip(link)} />
          <CopyField label="Straight to the shop" value={shopLink} display={strip(shopLink)} />
          <p className="pp-fine">{imported ? "Your existing tracked links remain valid. The identifier itself is not a discount code. Any existing coupons are listed below; their Shopify discount terms remain unchanged." : contract ? "Share the full tracked link. Your identifier is not a discount code. New and returning retail customers can qualify. Disclose your affiliate relationship when sharing." : <>Your code gives new customers {settings.customer_discount.pct}% off their first order.</>}</p>
        </div>
        <div className="pp-card pp-qrcard">
          <h2>QR code</h2>
          <div className="pp-qr-img" role="img" aria-label={`QR code for ${strip(link)}`} dangerouslySetInnerHTML={{ __html: qrSvg }} />
          <a className="btn btn-ghost" href={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(qrSvg)}`} download={`motion-${code.toLowerCase()}-qr.svg`}>Download QR</a>
        </div>
        {!contract && !imported && <div className="pp-card">
          <h2>For creators you recruit</h2>
          <CopyField label="Recruit link" value={recruit} display={strip(recruit)} />
          <p className="pp-fine">Creators who apply through this link join your team once they are approved. You earn {settings.overrides.l1}% of the sales they make.</p>
        </div>}
      </div>
    </div>
  )
}
