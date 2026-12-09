import { klaviyoServerSubscribe } from '@/lib/klaviyo-server'
import { FormError, formResponse, readForm, validEmail } from '@/lib/form-security'
import { limitSignupForm } from '@/lib/signup-rate-limit'

export async function POST(req: Request) {
  try {
    const body = await readForm(req, 2048)
    if (body.company) return Response.json({ ok: true })
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    if (!validEmail(email)) throw new FormError('Enter a valid email address.')
    if (body.emailConsent !== true) throw new FormError('Please confirm that you want email updates.')
    const phone = typeof body.phone === 'string' ? body.phone.trim() : undefined
    if (phone && (body.smsConsent !== true || !/^\+[1-9]\d{7,14}$/.test(phone))) throw new FormError('Enter a valid phone number and confirm optional text updates.')
    await limitSignupForm(req, email)
    const listId = (body.channel === 'newsletter' ? process.env.NEXT_PUBLIC_KLAVIYO_LIST_ID : process.env.NEXT_PUBLIC_KLAVIYO_GIVEAWAY_LIST_ID)?.trim()
    if (!listId) throw new FormError('Email signup is temporarily unavailable.', 503)
    const result = await klaviyoServerSubscribe({ email, phone, listId, source: typeof body.source === 'string' ? body.source.slice(0, 100) : 'MOTION website signup' })
    if (!result.ok) {
      // Diagnose missing/rejected credentials without logging provider bodies,
      // authorization headers or subscriber details.
      console.error('Klaviyo signup unavailable', {
        status: 'status' in result ? result.status : undefined,
        missingKey: 'skipped' in result && result.skipped,
      })
      throw new FormError('Signup is unavailable right now. Please try again later.', 503)
    }
    return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) { return formResponse(error) }
}
