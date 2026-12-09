import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { destroyAdminSession } from '@/lib/hq-admins'
import { HQ_COOKIE, hqCookieOptions } from '@/lib/hq-session'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  try { await destroyAdminSession(req.cookies.get(HQ_COOKIE)?.value) } catch { /* cookie is cleared below regardless */ }
  const res = NextResponse.json({ ok: true })
  res.cookies.set(HQ_COOKIE, '', { ...hqCookieOptions, maxAge: 0 })
  return res
}
