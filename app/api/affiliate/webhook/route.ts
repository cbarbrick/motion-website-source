import { NextResponse } from 'next/server'
import { verifyShopifyHmac } from '@/lib/shopify-webhook'
import { cancelAffiliateOrder, creditOrder } from '@/lib/affiliate-commissions'
import { affDbReady } from '@/lib/affiliate-db'

// POST /api/affiliate/webhook — Shopify "Order payment" (orders/paid) webhook for the AFFILIATE
// program. Separate from /api/giveaway/webhook: both are subscribed to orders/paid and run
// independently (one credits Urus entries, this one credits affiliate commissions).
// Register: Settings -> Notifications -> Webhooks -> "Order payment" -> this URL, JSON. Same
// signing secret as the giveaway webhook (SHOPIFY_WEBHOOK_SECRET).

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface ShopifyLineItem { product_id?: number | string; price?: string; total_discount?: string; discount_allocations?: { amount?: string }[]; gift_card?: boolean; sku?: string; title?: string; selling_plan_allocation?: unknown; selling_plan?: unknown; quantity?: number | string }
interface ShopifyOrder {
  landing_site?: string
  created_at?: string
  source_name?: string
  tags?: string
  purchasing_entity?: { company?: unknown }
  id: number | string
  email?: string
  contact_email?: string
  subtotal_price?: string
  current_subtotal_price?: string
  customer?: { email?: string; orders_count?: number | string; last_name?: string }
  billing_address?: { last_name?: string }
  discount_codes?: { code?: string }[]
  note_attributes?: { name?: string; value?: string }[]
  line_items?: ShopifyLineItem[]
}

export async function POST(req: Request) {
  const raw = await req.text()
  if (!verifyShopifyHmac(raw, req.headers.get('x-shopify-hmac-sha256'), process.env.AFFILIATE_SHOPIFY_WEBHOOK_SECRET || process.env.SHOPIFY_WEBHOOK_SECRET || '')) {
    return NextResponse.json({ ok: false, error: 'invalid signature' }, { status: 401 })
  }
  if (!affDbReady()) {
    return NextResponse.json({ ok: false, error: 'database unavailable' }, { status: 503 })
  }

  let order: ShopifyOrder
  try { order = JSON.parse(raw) } catch {
    return NextResponse.json({ ok: false, error: 'invalid JSON' }, { status: 400 })
  }

  if (!order || !/^\d+$/.test(String(order.id ?? '')) || !Array.isArray(order.line_items)) return NextResponse.json({ ok: false, error: 'invalid order payload' }, { status: 400 })
  const email = (order.email || order.contact_email || order.customer?.email || '').trim().toLowerCase()

  const discountCodes = (order.discount_codes ?? [])
    .map((d) => (d.code || '').trim().toUpperCase())
    .filter(Boolean)
  const refAttr = (order.note_attributes ?? []).find((n) => (n.name || '').toLowerCase() === 'motion_ref')
  const refCode = refAttr?.value ? refAttr.value.trim().toUpperCase() : null
  const productSubtotal = parseFloat(order.current_subtotal_price || order.subtotal_price || '0') || 0
  const ordersCount = Number(order.customer?.orders_count ?? 0) || 0
  const isSubscription = (order.line_items ?? []).some(
    (li) => li?.selling_plan_allocation != null || li?.selling_plan != null,
  )

  try {
    const topic = req.headers.get('x-shopify-topic') || 'orders/paid'
    if (!['orders/create', 'orders/paid', 'orders/cancelled'].includes(topic)) return NextResponse.json({ ok: false, error: 'unsupported topic' }, { status: 400 })
    if (topic === 'orders/cancelled') {
      const result = await cancelAffiliateOrder(String(order.id))
      console.info('[affiliate.delivery]', JSON.stringify({ topic, webhookId: req.headers.get('x-shopify-webhook-id'), rowsAffected: result.rowsAffected }))
      return NextResponse.json({ ok: true, ...result })
    }
    if (!email) { console.info('[affiliate.delivery]', JSON.stringify({ topic, webhookId: req.headers.get('x-shopify-webhook-id'), reason: 'no_email' })); return NextResponse.json({ ok: true, skipped: 'no email' }) }
    const result = await creditOrder({
      event: topic === 'orders/create' ? 'created' : 'paid',
      shopifyOrderId: String(order.id),
      googleAdsReferral: /[?&](?:gclid|gbraid|wbraid)=/i.test(order.landing_site || '') || order.note_attributes?.some(n => n.name === 'motion_ref_channel' && n.value === 'google_ads'),
      orderCreatedAt: order.created_at,
      sourceName: order.source_name,
      wholesale: !!order.purchasing_entity?.company || /(?:^|,)\s*(wholesale|b2b|resale)\s*(?:,|$)/i.test(order.tags || ''),
      refProof: order.note_attributes?.find(n => n.name === 'motion_ref_proof')?.value,
      contractLines: (order.line_items || []).map(line => ({ productId: String(line.product_id || ''), quantity: Number(line.quantity), price: Number(line.price), discount: line.discount_allocations ? line.discount_allocations.reduce((n, d) => n + Number(d.amount || 0), 0) : Number(line.total_discount || 0), giftCard: line.gift_card === true, excluded: /shipping.protection/i.test((line.title || '') + ' ' + (line.sku || '')) })),
      email,
      discountCodes,
      refCode,
      productSubtotal,
      ordersCount,
      isSubscription,
      customerLastName: order.billing_address?.last_name || order.customer?.last_name || '',
      itemCount: (order.line_items ?? []).reduce((n, li) => n + (Number(li?.quantity) || 0), 0),
    })
    console.info('[affiliate.delivery]', JSON.stringify({ topic, webhookId: req.headers.get('x-shopify-webhook-id'), credited: result.credited, reason: result.reason || 'credited' }))
    return NextResponse.json({ ok: true, ...result }, { status: 200 })
  } catch (e) {
    // 500 -> Shopify retries later (transient DB error).
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 })
  }
}
