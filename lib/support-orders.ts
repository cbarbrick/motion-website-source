import 'server-only'
import { consumeSupportRateLimit, getSupportSessionEmail } from '@/lib/support-auth'
import { supportJson } from '@/lib/support-http'
import { getSupportOrdersForEmail, type SupportOrderSummary } from '@/lib/support-shopify'

export function createOrderLookupHandler(deps: {
  sessionEmail: (request: Request) => Promise<string | null>
  rateLimit: (key: string, limit: number, seconds: number) => Promise<boolean>
  lookup: (email: string) => Promise<SupportOrderSummary>
}) {
  return async function getOrders(request: Request): Promise<Response> {
    if (request.headers.get('sec-fetch-site') === 'cross-site') return supportJson({ error: 'Please use order support from the MOTION website.' }, 403)
    try {
      const email = await deps.sessionEmail(request)
      if (!email) return supportJson({ error: 'Verify your email to see your orders here.' }, 401)
      if (!await deps.rateLimit(`orders:email:${email}`, 10, 60)) return supportJson({ error: 'Please wait a minute before refreshing your orders.' }, 429, { 'Retry-After': '60' })
      const summary = await deps.lookup(email)
      if (summary.status !== 'available') return supportJson({ error: 'Orders cannot be loaded here right now. You can still open your Shopify account below or contact the team.' }, 503)
      const [mailbox, domain] = email.split('@')
      return supportJson({ ok: true, accountLabel: `${mailbox[0]}•••@${domain}`, summary })
    } catch { return supportJson({ error: 'Order lookup is temporarily unavailable. Please open your Shopify account or contact the team.' }, 503) }
  }
}

export const getSupportOrders = createOrderLookupHandler({
  sessionEmail: getSupportSessionEmail, rateLimit: consumeSupportRateLimit, lookup: getSupportOrdersForEmail,
})
