import { redirect } from 'next/navigation'
import type { Metadata } from 'next'
import { requirePartner } from '@/lib/affiliate-session'
import { loadPortalSettings, getStashCansThisMonth } from '@/lib/affiliate-portal'
import { POUCH_HANDLE } from '@/lib/affiliate-stash'
import { getProduct } from '@/lib/shopify'
import { money } from '@/lib/partner-format'
import PartnerShop, { type ShopFlavor } from '@/components/partner/PartnerShop'

export const metadata: Metadata = { title: 'Partner shop' }
export const dynamic = 'force-dynamic'

const IMAGES: Record<string, string> = {
  'Blue Raspberry': '/bluerasp-pouch-v3.png',
  Mint: '/mint-pouch-v3.png',
  Mango: '/mango-pouch-v3.png',
}

// Flavors held back from sale on the storefront (mirrors the soldOut flag in components/BuildABox.tsx).
const SOLD_OUT = new Set(['Mint'])

export default async function PartnerShopPage() {
  const me = await requirePartner()
  if (['athlete_15_v1', 'bixgrow_v1'].includes(String(me.program_version))) redirect('/partners')
  if (me.status !== 'approved') return null
  const settings = await loadPortalSettings()
  const price = settings.partner_price
  const [product, used] = await Promise.all([getProduct(POUCH_HANDLE).catch(() => null), getStashCansThisMonth(me.id as string)])

  // Each flavor's single-can variant ("Blue Raspberry - 1 Can").
  const oneCans = (product?.variants.nodes ?? []).filter((v) => /\b1 can\b/i.test(v.title))
  const flavors: ShopFlavor[] = oneCans.map((v) => {
    const name = v.title.replace(/\s*-\s*1 can\s*$/i, '').trim()
    return { name, variantId: v.id, image: IMAGES[name] ?? '/can-v3.png', available: v.availableForSale && !SOLD_OUT.has(name) }
  })
  const retail = oneCans[0] ? parseFloat(oneCans[0].price.amount) : 0

  return (
    <div className="pp-page">
      <div className="pp-head">
        <div className="pp-kicker cyan">/ Partner shop</div>
        <h1>{money(price.per_can).replace('.00', '')} a can</h1>
        <p>Your partner price on every flavor{retail ? `. Retail is ${money(retail)} a can.` : '.'}</p>
      </div>
      {flavors.length === 0
        ? <div className="pp-card"><p className="pp-empty">The partner shop is not available right now. Please check back soon.</p></div>
        : <PartnerShop flavors={flavors} retail={retail} partnerPrice={price.per_can} cap={price.monthly_cap} used={used} partnerCode={me.code as string} />}
    </div>
  )
}
