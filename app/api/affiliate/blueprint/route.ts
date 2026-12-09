import { NextResponse } from 'next/server'
import { getSessionAffiliate } from '@/lib/affiliate-session'
import { setBlueprintStep } from '@/lib/partner-blueprint'

// POST /api/affiliate/blueprint { step, done } — the signed-in partner ticks a blueprint step.
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const me = await getSessionAffiliate()
  if (!me) return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 })
  const body = (await req.json().catch(() => null)) as { step?: unknown; done?: unknown } | null
  if (typeof body?.step !== 'string') return NextResponse.json({ ok: false, error: 'step required' }, { status: 400 })
  try {
    await setBlueprintStep(me.id as string, body.step, body.done !== false)
    return NextResponse.json({ ok: true })
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 400 })
  }
}
