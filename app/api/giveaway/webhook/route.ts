import { NextResponse } from 'next/server'
import crypto from 'node:crypto'
import { recordOrder, dbReady } from '@/lib/giveaway-db'
import { getGiveawayCatalog } from '@/lib/shopify'
import { giveawayOrderSpend, type GiveawayOrderLine } from '@/lib/giveaway-products'

// POST /api/giveaway/webhook — Shopify "Order payment" (orders/paid) webhook.
// Verifies the HMAC, then records the paid order into the Urus entry ledger.
// Register in Shopify: Settings → Notifications → Webhooks → "Order payment" → this URL,
// format JSON. The signing secret Shopify shows there goes in SHOPIFY_WEBHOOK_SECRET.

export const runtime = 'nodejs' // needs node crypto + raw body
export const dynamic = 'force-dynamic'

const SECRET = process.env.SHOPIFY_WEBHOOK_SECRET || ''

function verify(raw: string, hmacHeader: string | null): boolean {
  if (!SECRET || !hmacHeader) return false
  const digest = crypto.createHmac('sha256', SECRET).update(raw, 'utf8').digest('base64')
  try {
    return crypto.timingSafeEqual(Buffer.from(digest), Buffer.from(hmacHeader))
  } catch {
    return false
  }
}

interface ShopifyOrder {
  id: number | string
  name?: string
  email?: string
  contact_email?: string
  subtotal_price?: string
  total_price?: string
  currency?: string
  created_at?: string
  customer?: { first_name?: string; last_name?: string; phone?: string; email?: string }
  phone?: string
  line_items?: GiveawayOrderLine[]
  taxes_included?: boolean
  financial_status?: string
  test?: boolean
}

export async function POST(req: Request) {
  const raw = await req.text()
  const hmac = req.headers.get('x-shopify-hmac-sha256')

  if (!verify(raw, hmac)) {
    return NextResponse.json({ ok: false, error: 'invalid signature' }, { status: 401 })
  }

  if (!dbReady()) {
    // Never acknowledge an order we cannot persist. Keep the delivery retryable.
    return NextResponse.json({ ok: false, error: 'database unavailable' }, { status: 503 })
  }

  let order: ShopifyOrder
  try {
    order = JSON.parse(raw)
  } catch {
    return NextResponse.json({ ok: false, error: 'invalid JSON' }, { status: 400 })
  }

  if (!order || !order.id || !Array.isArray(order.line_items)) {
    return NextResponse.json({ ok: false, error: 'invalid order payload' }, { status: 400 })
  }
  if (order.test || order.financial_status !== 'paid') {
    return NextResponse.json({ ok: true, skipped: 'not a real paid order' }, { status: 200 })
  }

  const email = (order.email || order.contact_email || order.customer?.email || '').trim().toLowerCase()
  if (!email) {
    // No email to attribute entries to — ack and drop (guest/POS edge case).
    return NextResponse.json({ ok: true, skipped: 'no email' }, { status: 200 })
  }

  try {
    const catalog = await getGiveawayCatalog()
    const spend = giveawayOrderSpend(order.line_items, catalog, order.taxes_included)
    const result = await recordOrder({
      shopifyOrderId: String(order.id),
      orderName: order.name ?? null,
      email,
      firstName: order.customer?.first_name ?? null,
      lastName: order.customer?.last_name ?? null,
      phone: order.customer?.phone ?? order.phone ?? null,
      subtotal: parseFloat(order.subtotal_price || '0') || 0,
      total: parseFloat(order.total_price || '0') || 0,
      currency: order.currency ?? 'USD',
      ...spend,
      orderCreatedAt: order.created_at ?? null,
    })
    return NextResponse.json({ ok: true, ...result }, { status: 200 })
  } catch (e) {
    // 500 → Shopify retries later (transient DB error).
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 })
  }
}
