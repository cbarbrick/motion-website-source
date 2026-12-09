import { createReferralProof } from '@/lib/contract-referral'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { REF_COOKIE } from '@/lib/affiliate-ref'
import { getAffiliateByCode, recordClick } from '@/lib/affiliate-db'
import { athleteLandingForCode } from '@/lib/athlete-referrals'

// ── Affiliate referral link: /r/<code> (Phase 3) ──
// Sets the `motion_ref` attribution cookie (30 days), logs the click, then redirects into the
// site. The cookie is later stamped onto the cart (lib/affiliate-ref -> tagCartWithAffiliate) so
// the sale attributes to the affiliate at the Phase 4 commission webhook. No discount code is
// applied here — attribution is independent of pricing.

export const dynamic = 'force-dynamic' // never cache: every visit must set a fresh cookie

const REF_MAX_AGE = 60 * 60 * 24 * 30 // 30 days

// Only follow same-origin relative paths from ?to= (block open redirects).
function safeDest(to: string | null): string {
  if (to && to.startsWith('/') && !to.startsWith('//') && !/[\\\u0000-\u0020\u007f]/.test(to)) return to
  return '/'
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ code: string }> }) {
  const { code: raw } = await ctx.params
  const code = (raw || '').trim().toUpperCase()
  const valid = /^[A-Z0-9][A-Z0-9_-]{1,39}$/.test(code)

  const dest = safeDest(req.nextUrl.searchParams.get('to') ?? athleteLandingForCode(code) ?? null)
  // A relative Location preserves the browser's host and its referral cookies.
  const res = new NextResponse(null, { status: 307, headers: { Location: dest, 'Cache-Control': 'no-store' } })

  if (code === 'ALLIN') return res // Landing on Brendan's page, not a cookie, qualifies its cart.
  if (!valid) return res // malformed code -> just send them to the site, no cookie

  res.cookies.set(REF_COOKIE, code, {
    path: '/',
    maxAge: REF_MAX_AGE,
    sameSite: 'lax',
    httpOnly: false, // the client reads it to tag the cart (not sensitive — it's a public code)
    secure: process.env.NODE_ENV === 'production',
  })

  const landing = new URL(dest, req.url)
  if (['gclid', 'gbraid', 'wbraid'].some(key => landing.searchParams.has(key) || req.nextUrl.searchParams.has(key))) {
    res.cookies.set('motion_ref_channel', 'google_ads', { path: '/', maxAge: REF_MAX_AGE, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' })
  } else res.cookies.delete('motion_ref_channel')

  const proof = createReferralProof(code)
  if (proof) res.cookies.set('motion_ref_proof', proof, { path: '/', maxAge: REF_MAX_AGE, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' })
  else res.cookies.delete('motion_ref_proof')

  // Best-effort analytics: look up the affiliate + log the click. A missing table or DB outage
  // must not break the redirect, so everything here is wrapped and non-fatal.
  try {
    const affiliate = await getAffiliateByCode(code)
    if (affiliate?.program_version === 'bixgrow_v1' && affiliate.status === 'approved') res.cookies.set('motion_ref_program', 'bixgrow_v1', { path: '/', maxAge: REF_MAX_AGE, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' })
    else res.cookies.delete('motion_ref_program')
    await recordClick({
      code,
      affiliateId: (affiliate?.id as string | undefined) ?? null,
      landing: dest,
      referrer: req.headers.get('referer'),
      userAgent: req.headers.get('user-agent'),
    })
  } catch {
    /* non-fatal — cookie is already set, attribution still works via the cart tag */
  }

  return res
}
