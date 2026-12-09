import { bixgrowReferralRedirect } from '@/lib/bixgrow-referral'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { giveawayOn } from '@/lib/buybox-v2'
import { athleteReferralForPath } from '@/lib/athlete-referrals'

// Steve attribution (Sheet 2 §7): set the `motion_ref=steve` cookie when a visitor either lands on
// /steve OR arrives from stevewilldoit.com (his giveaway page links to the root domain, not /steve —
// this catches that traffic either way). The cookie drives the cart attribute + order tag downstream.
// /win: when the giveaway switch is off / past the end date, redirect the giveaway page to /shop (§6);
// /win/rules stays reachable for legal. Runs site-wide, but only WRITES the cookie for Steve traffic,
// so it never clobbers an affiliate /r/<code> attribution cookie on ordinary page views.
function fromSteve(req: NextRequest): boolean {
  if (req.nextUrl.pathname === '/steve') return true
  const ref = req.headers.get('referer')
  if (!ref) return false
  try {
    const host = new URL(ref).hostname.toLowerCase()
    return host === 'stevewilldoit.com' || host.endsWith('.stevewilldoit.com')
  } catch {
    return false
  }
}

export function middleware(req: NextRequest) {
  const legacyReferral = bixgrowReferralRedirect(new URL(req.url))
  if (legacyReferral) return NextResponse.redirect(new URL(legacyReferral, req.url))
  if (req.nextUrl.pathname === '/win' && !giveawayOn()) {
    return NextResponse.redirect(new URL('/shop', req.url))
  }

  const res = NextResponse.next()
  const athleteReferral = athleteReferralForPath(req.nextUrl.pathname)
  if (athleteReferral) res.headers.set('X-Robots-Tag', 'noindex, nofollow')
  if (!['motionpouches.com', 'www.motionpouches.com'].includes(req.nextUrl.hostname) || /^\/(partners(?:-hq)?|giveaway-hq|account|entries)(?:\/|$)/.test(req.nextUrl.pathname)) {
    res.headers.set('X-Robots-Tag', 'noindex, nofollow')
  }
  // Brendan credit is attached only when his page creates its dedicated cart.
  if (req.cookies.get('motion_ref')?.value.toUpperCase() === 'ALLIN') res.cookies.delete('motion_ref')
  if (!athleteReferral && fromSteve(req)) {
    res.cookies.set('motion_ref', 'steve', {
      path: '/',
      maxAge: 60 * 60 * 24 * 30, // 30 days
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
    })
  }
  return res
}

export const config = {
  // Run on real page routes only — skip API, Next internals, and static files so the referrer
  // check doesn't fire on asset requests (which don't carry the external referer anyway).
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|.*\\.[^/]+$).*)'],
}
