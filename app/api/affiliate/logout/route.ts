import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { destroySession } from '@/lib/affiliate-auth'
import { SESSION_COOKIE, sessionCookieOptions } from '@/lib/affiliate-session'

// POST /api/affiliate/logout — ends the partner's session and clears the cookie.

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  try {
    await destroySession(req.cookies.get(SESSION_COOKIE)?.value)
  } catch {
    /* clearing the cookie below still signs them out of this browser */
  }
  const res = NextResponse.json({ ok: true })
  res.cookies.set(SESSION_COOKIE, '', { ...sessionCookieOptions, maxAge: 0 })
  return res
}
