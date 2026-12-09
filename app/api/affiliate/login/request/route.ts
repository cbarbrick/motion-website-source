import { NextResponse } from 'next/server'
import { affDbReady } from '@/lib/affiliate-db'
import { issueLoginCode, LOGIN_CODE_MINUTES } from '@/lib/affiliate-auth'
import { sendAffiliateEmail, loginCodeEmail, affiliateEmailReady } from '@/lib/affiliate-email'

// POST /api/affiliate/login/request { email } — emails a one-time login code (Phase 6).
// Answers the same way whether or not the email belongs to a partner, so it can't be used to
// find out who is in the program.

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { email?: unknown } | null
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return NextResponse.json({ ok: false, error: 'Enter a valid email address.' }, { status: 400 })
  }
  if (!affDbReady() || (process.env.NODE_ENV === 'production' && !affiliateEmailReady())) {
    return NextResponse.json({ ok: false, error: 'Partner login is not available yet.' }, { status: 503 })
  }
  try {
    const issued = await issueLoginCode(email)
    if (issued.status === 'throttled') {
      return NextResponse.json({ ok: false, error: 'Too many codes requested. Wait a few minutes and try again.' }, { status: 429 })
    }
    if (issued.status === 'sent') {
      const sent = await sendAffiliateEmail(loginCodeEmail(email, issued.code, LOGIN_CODE_MINUTES))
      if (!sent.ok) console.error('[affiliate/login] send failed:', sent.error)
    }
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('[affiliate/login/request]', (e as Error).message)
    return NextResponse.json({ ok: false, error: 'Something went wrong. Please try again.' }, { status: 500 })
  }
}
