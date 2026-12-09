import 'server-only'
// ── Partner HQ session cookie (Phase 8) — Next.js glue over lib/hq-admins ──
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getAdminBySessionToken, type HqAdmin, type HqRole } from './hq-admins'
import { SESSION_DAYS } from './affiliate-auth'

export const HQ_COOKIE = 'motion_hq'
export const hqCookieOptions = {
  path: '/',
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  maxAge: SESSION_DAYS * 86_400,
}

export async function getSessionAdmin(): Promise<HqAdmin | null> {
  try {
    return await getAdminBySessionToken((await cookies()).get(HQ_COOKIE)?.value)
  } catch {
    return null
  }
}

// Gate for HQ pages and actions. `need: 'admin'` bounces managers back to the overview.
export async function requireAdmin(need: HqRole = 'manager'): Promise<HqAdmin> {
  const admin = await getSessionAdmin()
  if (!admin) redirect('/partners-hq/login')
  if (need === 'admin' && admin.role !== 'admin') redirect('/partners-hq?err=That+area+is+for+full+admins+only.')
  return admin
}
