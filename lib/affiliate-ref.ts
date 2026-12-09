// ── Affiliate referral attribution (client side) — Phase 3 ──
// A visitor who lands on /r/<code> gets a `motion_ref` cookie (30 days, set server-side by the
// route handler). When they add to cart, we stamp that code onto the cart as an attribute so it
// rides through Shopify checkout onto the order, where the Phase 4 commission webhook reads it.
//
// This is attribution ONLY — it never applies the affiliate's discount code (that's a separate
// pricing decision; auto-applying would double-discount on top of MIXBOX). The sale is still
// credited to the affiliate via this tag even when no code is entered.

import { ensureCartReferral } from './shopify'
import { getRefCode } from './referral-code'
export { getRefCode, REF_COOKIE, REF_ATTR } from './referral-code'

// Stamp the affiliate code onto the cart. No cookie -> no-op. Best-effort: a tagging failure must
// never block add-to-cart, so callers fire-and-forget and we swallow errors.
export async function tagCartWithAffiliate(cartId: string): Promise<void> {
  const code = getRefCode()
  if (!code || !cartId) return
  try {
    await ensureCartReferral(cartId, code)
  } catch {
    /* attribution is best-effort — never break the cart */
  }
}
