import { getSessionAffiliate } from '@/lib/affiliate-session'
import { getAgreement, signAgreement } from '@/lib/athlete-contract-db'
import { signStandardAgreement } from '@/lib/standard-affiliate'
import { STANDARD_SOURCE } from '@/lib/standard-affiliate-terms'
import { getPartnershipAcknowledgment } from '@/lib/partnership-acknowledgment'
import { readForm, formResponse, FormError, limitForm } from '@/lib/form-security'
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export async function POST(req: Request) {
  try {
    const body = await readForm(req)
    const me = await getSessionAffiliate()
    if (!me) throw new FormError('Sign in to review and sign your agreement.', 401)
    await limitForm(req, String(me.email), 'agreement-signature')
    const sign = me.source_program === STANDARD_SOURCE ? signStandardAgreement : signAgreement
    await sign(String(me.id), body, { userAgent: (req.headers.get('user-agent') || '').slice(0, 500) })
    return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) { return formResponse(e instanceof FormError ? e : new FormError((e as Error).message)) }
}
export async function GET() {
  const me = await getSessionAffiliate()
  if (!me) return Response.json({ error: 'Unauthorized' }, { status: 401 })
  const a = await getAgreement(String(me.id))
  if (!a || a.state === 'draft') return Response.json({ error: 'Agreement not available' }, { status: 404 })
  const acknowledgment = getPartnershipAcknowledgment(me.application_consent)
  const copy = `${a.document}\n\nSIGNATURE RECORD\n${JSON.stringify({ version: a.version, sha256: a.document_hash, acceptance: (a.details as Record<string, unknown>).acceptanceMode ?? 'countersigned', company: a.company_signature, affiliate: a.athlete_signature }, null, 2)}${acknowledgment ? `\n\nSEPARATE PDF ACKNOWLEDGMENT (NOT AN EXECUTED ATHLETE PARTNERSHIP)\n${JSON.stringify(acknowledgment, null, 2)}` : ''}`
  return new Response(copy, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Disposition': 'attachment; filename="MOTION-signed-agreement.txt"', 'Cache-Control': 'private, no-store' } })
}
