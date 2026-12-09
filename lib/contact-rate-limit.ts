import 'server-only'
import { createHmac } from 'node:crypto'
import { FormError, limitForm } from '@/lib/form-security'
import { getSupportCodeStore, supportCodeStoreConfigured } from '@/lib/support-code-store'
import { supportClientKey } from '@/lib/support-http'

// Contact delivery uses the same shared counter store as email verification.
// Keep the legacy form limiter for installations with only the original database.
export async function limitContactForm(request: Request, email: string) {
  const secret = process.env.SUPPORT_SESSION_SECRET?.trim()
  if (!secret || !/^[a-f0-9]{64}$/i.test(secret) || !supportCodeStoreConfigured()) {
    return limitForm(request, email, 'contact')
  }

  try {
    const store = await getSupportCodeStore()
    const now = Date.now()
    for (const [kind, value, maximum] of [
      ['ip', supportClientKey(request), 20],
      ['email', email.trim().toLowerCase(), 3],
    ] as const) {
      const hash = createHmac('sha256', Buffer.from(secret, 'hex'))
        .update(`contact-form:${kind}:${value}`).digest('hex')
      if (!await store.limit(hash, maximum, 15 * 60 * 1000, now)) {
        throw new FormError('Too many requests. Please try again in 15 minutes.', 429)
      }
    }
  } catch (error) {
    if (error instanceof FormError) throw error
    throw new FormError('This form is temporarily unavailable. Please try again later.', 503)
  }
}
