import { klaviyoServerEvent } from '@/lib/klaviyo-server'
import { FormError, formResponse, readForm, validEmail } from '@/lib/form-security'
import { limitMarketingEvent } from '@/lib/signup-rate-limit'
import { CONSENT_KEY, parsePrivacy } from '@/lib/privacy'

const ALLOWED_EVENTS = new Set(['Submitted Email Signup', 'Giveaway Waiver Accepted'])
export async function POST(req: Request) {
  try {
    const body = await readForm(req, 4096)
    const raw = req.headers.get('cookie')?.split('; ').find(item => item.startsWith(`${CONSENT_KEY}=`))?.slice(CONSENT_KEY.length + 1)
    if (!raw || !parsePrivacy(decodeURIComponent(raw))?.marketing || req.headers.get('sec-gpc') === '1') throw new FormError('Marketing cookies are not enabled.', 403)
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    if (!validEmail(email) || typeof body.event !== 'string' || !ALLOWED_EVENTS.has(body.event)) throw new FormError('Invalid event.')
    await limitMarketingEvent(req, email)
    const properties: Record<string, string> = {}
    if (body.properties && typeof body.properties === 'object') {
      for (const key of ['Source', 'Offer', 'Interest', 'instagram_handle', 'giveaway', 'source']) {
        const value = (body.properties as Record<string, unknown>)[key]
        if (typeof value === 'string') properties[key] = value.slice(0, 200)
      }
    }
    const result = await klaviyoServerEvent({ event: body.event, email, properties })
    if (!result.ok) throw new FormError('Unable to record event.', 503)
    return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) { return formResponse(error) }
}
