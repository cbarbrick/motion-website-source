import 'server-only'
import { createHmac } from 'node:crypto'
import { FormError, limitForm } from '@/lib/form-security'
import { getSupportCodeStore, supportCodeStoreConfigured } from '@/lib/support-code-store'
import { supportClientKey } from '@/lib/support-http'

// Reuse the configured shared counter service, with separate signup buckets so
// newsletter/giveaway attempts cannot consume contact or verification limits.
export async function limitSignupForm(request: Request, email: string) {
  return limitMarketingForm(request, email, 'subscribe')
}

export async function limitMarketingEvent(request: Request, email: string) {
  return limitMarketingForm(request, email, 'marketing-event')
}

async function limitMarketingForm(request: Request, email: string, scope: 'subscribe' | 'marketing-event') {
  const secret = process.env.SUPPORT_SESSION_SECRET?.trim()
  if (!secret || !/^[a-f0-9]{64}$/i.test(secret) || !supportCodeStoreConfigured()) {
    return limitForm(request, email, scope)
  }

  try {
    const store = await getSupportCodeStore()
    const now = Date.now()
    for (const [kind, value, maximum] of [
      ['ip', supportClientKey(request), 20],
      ['email', email.trim().toLowerCase(), 3],
    ] as const) {
      const hash = createHmac('sha256', Buffer.from(secret, 'hex'))
        .update(`${scope}-form:${kind}:${value}`).digest('hex')
      if (!await store.limit(hash, maximum, 15 * 60 * 1000, now)) {
        throw new FormError('Too many requests. Please try again in 15 minutes.', 429)
      }
    }
  } catch (error) {
    if (error instanceof FormError) throw error
    throw new FormError('This form is temporarily unavailable. Please try again later.', 503)
  }
}
