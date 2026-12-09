import { NextResponse } from 'next/server'
import { timingSafeEqual } from 'node:crypto'
import { affDbReady } from '@/lib/affiliate-db'
import { listApplications, approveAffiliate, rejectAffiliate } from '@/lib/affiliate-applications'

// Admin: review partner applications (Phase 6 — the Phase 8 admin panel will sit on top of this).
//   GET  /api/affiliate/admin/applications?status=pending        -> list
//   POST /api/affiliate/admin/applications { id, action: 'approve' | 'reject', createCode? }
// Approving creates the partner's Shopify discount code and sends the welcome email.
// Gated by AFFILIATE_ADMIN_KEY (`Authorization: Bearer <key>`). Fails CLOSED: with no key set,
// nobody gets in — this returns applicant PII and can create live discount codes.

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function authorized(req: Request): boolean {
  const key = process.env.AFFILIATE_ADMIN_KEY
  if (!key) return false
  const given = Buffer.from((req.headers.get('authorization') || '').replace(/^Bearer\s+/i, ''))
  const want = Buffer.from(key)
  return given.length === want.length && timingSafeEqual(given, want)
}

const deny = () => NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 })
const noDb = () => NextResponse.json({ ok: false, error: 'db not configured' }, { status: 503 })

export async function GET(req: Request) {
  if (!authorized(req)) return deny()
  if (!affDbReady()) return noDb()
  const status = new URL(req.url).searchParams.get('status') || 'pending'
  try {
    return NextResponse.json({ ok: true, status, applications: await listApplications(status) })
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 })
  }
}

export async function POST(req: Request) {
  if (!authorized(req)) return deny()
  if (!affDbReady()) return noDb()
  const body = (await req.json().catch(() => null)) as { id?: unknown; action?: unknown; createCode?: unknown } | null
  const id = typeof body?.id === 'string' ? body.id : ''
  if (!id) return NextResponse.json({ ok: false, error: 'id required' }, { status: 400 })
  try {
    if (body?.action === 'approve') {
      return NextResponse.json({ ok: true, ...(await approveAffiliate(id, { createCode: body.createCode !== false })) })
    }
    if (body?.action === 'reject') {
      await rejectAffiliate(id)
      return NextResponse.json({ ok: true, id, rejected: true })
    }
    return NextResponse.json({ ok: false, error: 'action must be approve or reject' }, { status: 400 })
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 400 })
  }
}
