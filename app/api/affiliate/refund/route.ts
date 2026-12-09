import { NextResponse } from 'next/server'
import { verifyShopifyHmac } from '@/lib/shopify-webhook'
import { reverseOrder } from '@/lib/affiliate-commissions'
import { affDbReady } from '@/lib/affiliate-db'

// POST /api/affiliate/refund — Shopify "Refund create" (refunds/create) webhook. Reverses the
// affiliate commission on the order proportionally to the refunded PRODUCT amount (excludes
// shipping/tax). Register: Settings -> Notifications -> Webhooks -> "Refund create" -> this URL,
// JSON. Same signing secret (SHOPIFY_WEBHOOK_SECRET).

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface ShopifyRefundLineItem { subtotal?: number | string; line_item?: { product_id?: number | string; gift_card?: boolean; title?: string; sku?: string } }
interface ShopifyRefund {
  id?: number | string
  order_id?: number | string
  refund_line_items?: ShopifyRefundLineItem[]
}

export async function POST(req: Request) {
  const raw = await req.text()
  if (!verifyShopifyHmac(raw, req.headers.get('x-shopify-hmac-sha256'), process.env.AFFILIATE_SHOPIFY_WEBHOOK_SECRET || process.env.SHOPIFY_WEBHOOK_SECRET || '')) {
    return NextResponse.json({ ok: false, error: 'invalid signature' }, { status: 401 })
  }
  if (!affDbReady()) {
    return NextResponse.json({ ok: false, error: 'database unavailable' }, { status: 503 })
  }

  let refund: ShopifyRefund
  try { refund = JSON.parse(raw) } catch {
    return NextResponse.json({ ok: false, error: 'invalid JSON' }, { status: 400 })
  }
  if (!refund || !/^\d+$/.test(String(refund.id ?? '')) || !/^\d+$/.test(String(refund.order_id ?? '')) || !Array.isArray(refund.refund_line_items)) {
    return NextResponse.json({ ok: false, error: 'invalid refund payload' }, { status: 400 })
  }
  if (refund.refund_line_items.some(li => !li || !Number.isFinite(Number(li.subtotal)) || Number(li.subtotal) < 0)) {
    return NextResponse.json({ ok: false, error: 'invalid refund amount' }, { status: 400 })
  }

  // Product-only refunded amount = sum of refund line-item subtotals (pre-tax, excludes shipping).
  const refundedProductAmount = (refund.refund_line_items ?? []).reduce(
    (sum, li) => sum + (parseFloat(String(li.subtotal ?? 0)) || 0),
    0,
  )

  try {
    const result = await reverseOrder({
      shopifyRefundId: String(refund.id),
      shopifyOrderId: String(refund.order_id),
      refundedProductAmount,
      contractLines: refund.refund_line_items.map(li => ({ productId: String(li.line_item?.product_id || ''), quantity: 1, price: Number(li.subtotal), discount: 0, giftCard: li.line_item?.gift_card === true, excluded: /shipping.protection/i.test((li.line_item?.title || '') + ' ' + (li.line_item?.sku || '')) })),
    })
    console.info('[affiliate.delivery]', JSON.stringify({ topic: 'refunds/create', webhookId: req.headers.get('x-shopify-webhook-id'), rowsAffected: result.rowsAffected }))
    return NextResponse.json({ ok: true, ...result }, { status: 200 })
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 })
  }
}
