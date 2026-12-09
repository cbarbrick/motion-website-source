import { NextResponse } from 'next/server'
import { readForm, limitForm, formResponse } from '@/lib/form-security'
import { affDbReady } from '@/lib/affiliate-db'
import { submitApplication, type ApplicationInput } from '@/lib/affiliate-applications'

// Public standard signup. Approval is automatic; verified email and signed terms activate earning.

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  let body: ApplicationInput & { company?: unknown }
  try {
    body = await readForm(req) as unknown as ApplicationInput & { company?: unknown }
  } catch (error) { return formResponse(error) }
  // Honeypot: real people never fill the hidden "company" field. Pretend it worked.
  if (typeof body.company === 'string' && body.company.trim()) return NextResponse.json({ ok: true })

  if (!affDbReady()) {
    return NextResponse.json({ ok: false, error: 'Applications are not open yet. Please try again soon.' }, { status: 503 })
  }
  try {
    await limitForm(req, typeof body.email === 'string' ? body.email : '', 'application')
    const result = await submitApplication(body)
    if (!result.ok) return NextResponse.json(result, { status: result.field === 'email' || result.field === 'code' ? 409 : 400 })
    return NextResponse.json({ ok: true })
  } catch (e) {
    return formResponse(e)
  }
}
