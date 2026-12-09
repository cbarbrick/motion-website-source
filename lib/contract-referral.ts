import { createHmac, timingSafeEqual } from 'node:crypto'
const key = () => process.env.AFFILIATE_SESSION_SECRET || process.env.SHOPIFY_WEBHOOK_SECRET
export function createReferralProof(code: string, now = Date.now()): string | null {
  const secret = key()
  if (!secret) return null
  const data = `${code.toUpperCase()}.${now}`
  return `${data}.${createHmac('sha256', secret).update(data).digest('base64url')}`
}
export function verifyReferralProof(token: string | undefined, code: string, orderAt: string): boolean {
  const secret = key()
  if (!secret || !token || token.length > 200) return false
  const [savedCode, timestamp, signature, extra] = token.split('.')
  if (extra || savedCode !== code || !/^\d{13}$/.test(timestamp || '') || !signature) return false
  const expected = createHmac('sha256', secret).update(`${savedCode}.${timestamp}`).digest('base64url')
  const a = Buffer.from(signature), b = Buffer.from(expected)
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false
  const elapsed = new Date(orderAt).getTime() - Number(timestamp)
  return Number.isFinite(elapsed) && elapsed >= 0 && elapsed <= 30 * 86400000
}
