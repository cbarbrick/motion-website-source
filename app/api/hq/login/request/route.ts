import { NextResponse } from 'next/server'
import { affDbReady } from '@/lib/affiliate-db'
import { issueAdminLoginCode } from '@/lib/hq-admins'
import { LOGIN_CODE_MINUTES } from '@/lib/affiliate-auth'
import { sendAffiliateEmail, adminLoginCodeEmail, affiliateEmailReady } from '@/lib/affiliate-email'

// POST /api/hq/login/request { email } — emails a one-time code to an admin or manager.
// Same answer whether or not the address has access.
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { email?: unknown } | null
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return NextResponse.json({ ok: false, error: 'Enter a valid email address.' }, { status: 400 })
  if (!affDbReady() || (process.env.NODE_ENV === 'production' && !affiliateEmailReady())) {
    return NextResponse.json({ ok: false, error: 'Sign-in is not available yet.' }, { status: 503 })
  }
  try {
    const issued = await issueAdminLoginCode(email)
    if (issued.status === 'throttled') return NextResponse.json({ ok: false, error: 'Too many codes requested. Wait a few minutes and try again.' }, { status: 429 })
    if (issued.status === 'sent') {
      const sent = await sendAffiliateEmail(adminLoginCodeEmail(email, issued.code, LOGIN_CODE_MINUTES))
      if (!sent.ok) console.error('[hq/login] send failed:', sent.error)
    }
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('[hq/login/request]', (e as Error).message)
    return NextResponse.json({ ok: false, error: 'Something went wrong. Please try again.' }, { status: 500 })
  }
}
