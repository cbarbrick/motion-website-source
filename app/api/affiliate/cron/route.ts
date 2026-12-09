import { NextResponse } from 'next/server'
import { timingSafeEqual } from 'node:crypto'
import { runAffiliateJobs, approvePendingCommissions, recalcTiers, buildPayouts } from '@/lib/affiliate-jobs'
import { affDbReady } from '@/lib/affiliate-db'

// GET /api/affiliate/cron — Phase 5 monthly automation, fired by a single daily Vercel cron
// (see vercel.json). Runs approvals every day; tier recalc + payout batch only on payout day.
// Vercel attaches `Authorization: Bearer $CRON_SECRET` to scheduled requests.
// A missing secret must never allow public requests to run partner financial jobs.
//
// Manual testing (with the secret): ?force=monthly runs tiers+payouts regardless of date;
// ?job=approve|tiers|payouts runs one job.

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret?.trim()) return false
  const supplied = Buffer.from(req.headers.get('authorization') || '')
  const expected = Buffer.from(`Bearer ${secret}`)
  return supplied.length === expected.length && timingSafeEqual(supplied, expected)
}

export async function GET(req: Request) {
  if (!authorized(req)) {
    return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 })
  }
  if (!affDbReady()) {
    return NextResponse.json({ ok: false, error: 'database unavailable' }, { status: 503 })
  }

  const url = new URL(req.url)
  const job = url.searchParams.get('job')
  const force = url.searchParams.get('force')

  try {
    if (job === 'approve') return NextResponse.json({ ok: true, approve: await approvePendingCommissions() })
    if (job === 'tiers') return NextResponse.json({ ok: true, tiers: await recalcTiers() })
    if (job === 'payouts') return NextResponse.json({ ok: true, payouts: await buildPayouts() })
    if (force === 'monthly') {
      return NextResponse.json({
        ok: true,
        forced: true,
        approve: await approvePendingCommissions(),
        tiers: await recalcTiers(),
        payouts: await buildPayouts(),
      })
    }
    return NextResponse.json({ ok: true, ...(await runAffiliateJobs()) })
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 })
  }
}
