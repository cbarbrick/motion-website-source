import { NextResponse } from 'next/server'
import { getSessionAffiliate } from '@/lib/affiliate-session'
import { loadPortalSettings } from '@/lib/affiliate-portal'
import { getStashCodeForOrder, POUCH_HANDLE } from '@/lib/affiliate-stash'
import { getProduct } from '@/lib/shopify'

// POST /api/affiliate/stash { cans } — returns the signed-in partner's private partner-price code
// for a shop order of that many cans (creating it in Shopify on first use). Enforces the monthly
// can cap; the retail price is read server-side, never trusted from the browser.
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const me = await getSessionAffiliate()
  if (!me) return NextResponse.json({ ok: false, error: 'Please sign in again.' }, { status: 401 })
  if (me.program_version === 'athlete_15_v1') return NextResponse.json({ ok: false, error: 'Your benefits are defined by your signed agreement.' }, { status: 403 })
  const body = (await req.json().catch(() => null)) as { cans?: unknown } | null
  const cans = Number(body?.cans)
  try {
    const product = await getProduct(POUCH_HANDLE)
    const oneCan = product?.variants.nodes.find((v) => /\b1 can\b/i.test(v.title))
    if (!oneCan) return NextResponse.json({ ok: false, error: 'The partner shop is not available yet.' }, { status: 503 })
    const settings = await loadPortalSettings()
    const result = await getStashCodeForOrder(me, cans, parseFloat(oneCan.price.amount), settings.partner_price)
    if (!result.ok) return NextResponse.json({ ok: false, error: result.error }, { status: result.status })
    return NextResponse.json({ ok: true, code: result.code })
  } catch (e) {
    console.error('[affiliate/stash]', (e as Error).message)
    return NextResponse.json({ ok: false, error: 'Something went wrong. Please try again.' }, { status: 500 })
  }
}
