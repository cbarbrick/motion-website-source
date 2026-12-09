import 'server-only'
// ── Partner portal session cookie (Phase 6) ──
// Thin Next.js glue over lib/affiliate-auth: the session token lives in an httpOnly cookie.
// Server-only (uses next/headers).

import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getAffiliateBySessionToken, SESSION_DAYS } from './affiliate-auth'

export const SESSION_COOKIE = 'motion_partner'

export const sessionCookieOptions = {
  path: '/',
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  maxAge: SESSION_DAYS * 86_400,
}

export async function getSessionToken(): Promise<string | undefined> {
  return (await cookies()).get(SESSION_COOKIE)?.value
}

// The signed-in partner's row, or null. Never throws — a DB outage reads as signed-out.
export async function getSessionAffiliate() {
  try {
    return await getAffiliateBySessionToken(await getSessionToken())
  } catch {
    return null
  }
}

// For portal pages: the signed-in partner, or a redirect to the sign-in page.
export async function requirePartner(): Promise<Record<string, unknown>> {
  const me = await getSessionAffiliate()
  if (!me) redirect('/partners/login')
  return me
}
