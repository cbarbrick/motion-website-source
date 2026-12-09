import { NextResponse } from 'next/server'
import { affDbReady } from '@/lib/affiliate-db'
import { verifyAdminLoginCode } from '@/lib/hq-admins'
import { HQ_COOKIE, hqCookieOptions } from '@/lib/hq-session'

// POST /api/hq/login/verify { email, code } — opens an admin-panel session (httpOnly cookie).
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { email?: unknown; code?: unknown } | null
  const email = typeof body?.email === 'string' ? body.email : ''
  const code = typeof body?.code === 'string' ? body.code : ''
  if (!email || !code) return NextResponse.json({ ok: false, error: 'Enter the code from your email.' }, { status: 400 })
  if (!affDbReady()) return NextResponse.json({ ok: false, error: 'Sign-in is not available yet.' }, { status: 503 })
  try {
    const token = await verifyAdminLoginCode(email, code)
    if (!token) return NextResponse.json({ ok: false, error: 'That code is wrong or expired. Request a new one.' }, { status: 401 })
    const res = NextResponse.json({ ok: true })
    res.cookies.set(HQ_COOKIE, token, hqCookieOptions)
    return res
  } catch (e) {
    console.error('[hq/login/verify]', (e as Error).message)
    return NextResponse.json({ ok: false, error: 'Something went wrong. Please try again.' }, { status: 500 })
  }
}
