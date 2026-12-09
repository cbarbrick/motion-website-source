import { timingSafeEqual } from 'node:crypto'
import { sql } from '@/lib/affiliate-db'
import { adminGraphQL, shopifyAdminReady } from '@/lib/shopify-admin'
import { affiliateEmailReady, sendAffiliateEmail } from '@/lib/affiliate-email'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const respond = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
function authorized(req: Request) {
  const key = process.env.AFFILIATE_ADMIN_KEY
  if (!key) return false
  const supplied = Buffer.from(req.headers.get('authorization') || '')
  const expected = Buffer.from(`Bearer ${key}`)
  return supplied.length === expected.length && timingSafeEqual(supplied, expected)
}

// Operations-only readiness check. Never returns credentials, customer details, or email content.
export async function GET(req: Request) {
  if (!authorized(req)) return respond({ ok: false }, 401)
  const checks: Record<string, unknown> = {
    database: { configured: Boolean(sql), connected: false },
    email: { configured: affiliateEmailReady() },
    shopify: { configured: shopifyAdminReady(), connected: false },
    webhook: { configured: Boolean(process.env.AFFILIATE_SHOPIFY_WEBHOOK_SECRET || process.env.SHOPIFY_WEBHOOK_SECRET) },
    cron: { configured: Boolean(process.env.CRON_SECRET) },
  }
  await Promise.all([
    (async () => {
      if (!sql) return
      try {
        const rows = await sql`SELECT count(*)::int AS accounts FROM affiliates`
        checks.database = { configured: true, connected: true, accounts: rows[0].accounts }
      } catch { checks.database = { configured: true, connected: false } }
    })(),
    (async () => {
      if (!shopifyAdminReady()) return
      try {
        const result = await adminGraphQL<{ shop: { name: string } }>('query AffiliateConnectionCheck { shop { name } }')
        checks.shopify = { configured: true, connected: Boolean(result.shop?.name) }
      } catch { checks.shopify = { configured: true, connected: false } }
    })(),
  ])
  return respond({ checks })
}

// Fixed Resend test sink: exercises the real sender without emailing a person or creating a login.
export async function POST(req: Request) {
  if (!authorized(req)) return respond({ ok: false }, 401)
  const action = new URL(req.url).searchParams.get('action')
  if (action === 'email-test') {
    const result = await sendAffiliateEmail({
      to: 'delivered@resend.dev',
      subject: 'MOTION affiliate connection check',
      text: 'Provider integration test only. No customer account, agreement, or login code is attached.',
      html: '<p>Provider integration test only. No customer account, agreement, or login code is attached.</p>',
    })
    return respond({ ok: result.ok && !result.dev, id: result.id, error: result.ok ? undefined : 'Email provider rejected the connection test.' }, result.ok && !result.dev ? 200 : 503)
  }
  if (action === 'email-status') {
    const id = new URL(req.url).searchParams.get('id') || ''
    if (!/^[a-f0-9-]{36}$/i.test(id) || !process.env.RESEND_API_KEY) return respond({ ok: false }, 400)
    const response = await fetch(`https://api.resend.com/emails/${id}`, { headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}` }, cache: 'no-store' })
    const data = await response.json().catch(() => ({})) as { last_event?: string }
    return respond({ ok: response.ok, event: data.last_event }, response.ok ? 200 : 503)
  }
  return respond({ ok: false }, 400)
}
