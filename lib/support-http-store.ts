import 'server-only'
import type { CodeReservation, SupportCodeStore } from '@/lib/support-code-store'

// Dedicated server-to-server access to expiring verification state. This is not
// the giveaway ledger and never receives raw email addresses or verification codes.
export function supportHttpStoreConfig() {
  const url = process.env.SUPPORT_CODE_STORE_URL?.trim()
  const token = process.env.SUPPORT_CODE_STORE_TOKEN?.trim()
  if (!url || !token || !/^[a-f0-9]{64}$/.test(token)) return null
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'https:' || !/^[a-z0-9]+\.supabase\.co$/.test(parsed.hostname)
      || parsed.pathname !== '/functions/v1/motion-website-support-store'
      || parsed.username || parsed.password || parsed.search || parsed.hash) return null
    return { url, token }
  } catch { return null }
}

export function createHttpSupportCodeStore(config: { url: string; token: string }, fetchImpl: typeof fetch = fetch): SupportCodeStore {
  async function call(action: string, input: Record<string, unknown>) {
    const response = await fetchImpl(config.url, {
      method: 'POST', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(8_000),
      headers: { Authorization: `Bearer ${config.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, input }),
    })
    if (!response.ok) throw new Error('Shared support verification store unavailable')
    const result = await response.json()
    if (!result || typeof result !== 'object' || typeof result.allowed !== 'boolean') {
      throw new Error('Invalid support verification store response')
    }
    return result.allowed as boolean
  }
  return {
    limit: (keyHash: string, maximum: number, windowMs: number) => call('limit', { keyHash, maximum, windowMs }),
    reserve: (input: CodeReservation) => call('reserve', { emailHash: input.emailHash, id: input.id, codeHash: input.codeHash }),
    async markDelivered(emailHash: string, id: string) {
      if (!await call('delivered', { emailHash, id })) throw new Error('Support verification delivery was not recorded')
    },
    consume: (emailHash: string, id: string, codeHash: string) => call('consume', { emailHash, id, codeHash }),
  }
}
