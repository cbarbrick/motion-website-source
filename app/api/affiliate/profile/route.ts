import { readForm, formResponse } from '@/lib/form-security'
import { NextResponse } from 'next/server'
import { getSessionAffiliate } from '@/lib/affiliate-session'
import { updatePartnerProfile } from '@/lib/affiliate-portal'

// POST /api/affiliate/profile — the signed-in partner updates their own handles + payout details.
// Email, code, tier and rate are NOT editable here (those are admin-only).
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const me = await getSessionAffiliate()
  if (!me) return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 })
  let b: Record<string, unknown>
  try { b = await readForm(req) } catch (error) { return formResponse(error) }
  const s = (v: unknown) => (typeof v === 'string' ? v : undefined)
  const payoutEmail = s(b.payoutEmail)?.trim()
  const handlePayment = me.program_version === 'bixgrow_v1' && ['venmo', 'cashapp'].includes(String(b.payoutMethod))
  if (payoutEmail && !handlePayment && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(payoutEmail)) {
    return NextResponse.json({ ok: false, error: 'Enter a valid payout email.' }, { status: 400 })
  }
  if (b.payoutMethod !== undefined && !['', 'paypal', 'bank', ...(me.program_version === 'bixgrow_v1' ? ['venmo', 'cashapp'] : [])].includes(String(b.payoutMethod))) {
    return NextResponse.json({ ok: false, error: 'Choose a supported payout method.' }, { status: 400 })
  }
  try {
    await updatePartnerProfile(me.id as string, {
      phone: s(b.phone), instagram: s(b.instagram), tiktok: s(b.tiktok), payoutMethod: s(b.payoutMethod), payoutEmail,
    })
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('[affiliate/profile]', (e as Error).message)
    return NextResponse.json({ ok: false, error: 'Something went wrong.' }, { status: 500 })
  }
}
