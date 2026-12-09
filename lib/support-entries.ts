import 'server-only'
import { consumeSupportRateLimit, getSupportSessionEmail } from '@/lib/support-auth'
import { supportJson } from '@/lib/support-http'
import { getGiveawaySummaryForEmail, type GiveawaySummary } from '@/lib/viralsweep'
import { getPurchaseEntryEstimate } from '@/lib/shopify-entry-estimates'
import type { PurchaseEntryEstimate } from '@/lib/purchase-entry-estimate'

type Dependencies = {
  sessionEmail: (request: Request) => Promise<string | null>
  rateLimit: (key: string, limit: number, seconds: number) => Promise<boolean>
  lookup: (email: string) => Promise<GiveawaySummary>
  estimate?: (email: string) => Promise<PurchaseEntryEstimate>
}

// Dependency injection tests this boundary without customer data or live APIs.
export function createEntryLookupHandler({ sessionEmail, rateLimit, lookup, estimate }: Dependencies) {
  return async function getEntries(request: Request): Promise<Response> {
    if (request.headers.get('sec-fetch-site') === 'cross-site') {
      return supportJson({ error: 'Please check your entries from the MOTION website.' }, 403)
    }
    let authenticated = false
    let accountLabel = ''
    try {
      const email = await sessionEmail(request)
      if (!email) return supportJson({ error: 'Verify your email to see your entries.' }, 401)
      authenticated = true
      const [mailbox, domain] = email.split('@')
      accountLabel = `${mailbox[0]}•••@${domain}`
      if (!await rateLimit(`entries:email:${email}`, 10, 60)) {
        return supportJson({ authenticated, accountLabel, error: 'Please wait a minute before refreshing your entries.' }, 429, { 'Retry-After': '60' })
      }
      // A supplied query/body email never selects the record.
      const [summary, purchaseEstimate] = await Promise.all([
        lookup(email).catch(() => ({ status: 'unavailable', source: 'viralsweep' } as const)),
        estimate?.(email).catch(() => ({ status: 'unavailable', source: 'shopify' } as const)),
      ])
      if ((summary.status === 'not_configured' || summary.status === 'unavailable') && purchaseEstimate?.status !== 'available') {
        return supportJson({ authenticated, accountLabel, error: 'Giveaway entry lookup is temporarily unavailable. Contact the team to check your record.' }, 503)
      }
      return supportJson({ ok: true, accountLabel, summary, ...(purchaseEstimate ? { purchaseEstimate } : {}) })
    } catch {
      return supportJson({ authenticated, accountLabel, error: 'We couldn’t load your entries. Please try again later or contact the team.' }, 503)
    }
  }
}

export const getSupportEntries = createEntryLookupHandler({
  sessionEmail: getSupportSessionEmail,
  rateLimit: consumeSupportRateLimit,
  lookup: getGiveawaySummaryForEmail,
  estimate: getPurchaseEntryEstimate,
})
