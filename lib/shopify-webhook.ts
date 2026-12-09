import crypto from 'node:crypto'

// Verify a Shopify webhook HMAC against the raw request body. Shopify signs every admin-registered
// webhook with the store's single webhook signing secret (Settings -> Notifications), so the
// giveaway and affiliate webhooks share SHOPIFY_WEBHOOK_SECRET.
export function verifyShopifyHmac(raw: string, hmacHeader: string | null, secret = process.env.SHOPIFY_WEBHOOK_SECRET || ''): boolean {
  if (!secret || !hmacHeader) return false
  const digest = crypto.createHmac('sha256', secret).update(raw, 'utf8').digest('base64')
  try {
    return crypto.timingSafeEqual(Buffer.from(digest), Buffer.from(hmacHeader))
  } catch {
    return false
  }
}
