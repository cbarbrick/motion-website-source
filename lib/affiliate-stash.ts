// ── Partner-price ("stash") code (Phase 7) ──
// The portal shop sells a partner their own product at the partner price (affiliate_settings
// `partner_price.per_can`). It works through a private, unguessable Shopify discount code made
// the first time the partner checks out: a fixed amount off each can. Orders that use it are
// logged by the commission webhook (never commissionable) and counted against the monthly cap.

import { randomBytes } from 'node:crypto'
import { sql, ensureAffiliateSchema } from './affiliate-db'
import { createPartnerStashCode, getProductGid, shopifyAdminReady } from './shopify-admin'
import { getStashCansThisMonth, type PartnerPrice } from './affiliate-portal'

export const POUCH_HANDLE = process.env.NEXT_PUBLIC_SHOPIFY_PRODUCT_HANDLE || 'motion-neuro-pouch'

export type StashResult =
  | { ok: true; code: string }
  | { ok: false; error: string; status: number }

// Returns the partner's stash code for an order of `cans` at `retailPerCan`, creating the Shopify
// code on first use. Refuses when the order would pass the monthly cap.
export async function getStashCodeForOrder(
  a: Record<string, unknown>,
  cans: number,
  retailPerCan: number,
  price: PartnerPrice,
): Promise<StashResult> {
  if (!sql) return { ok: false, error: 'The partner shop is not available yet.', status: 503 }
  await ensureAffiliateSchema()
  if (a.status !== 'approved') return { ok: false, error: 'The partner shop opens once you are approved.', status: 403 }
  if (!Number.isInteger(cans) || cans < 1) return { ok: false, error: 'Add at least one can.', status: 400 }

  const id = a.id as string
  if (price.monthly_cap > 0) {
    const used = await getStashCansThisMonth(id)
    const left = Math.max(0, price.monthly_cap - used)
    if (cans > left) {
      return {
        ok: false,
        status: 400,
        error: left === 0
          ? `You have used all ${price.monthly_cap} partner-price cans for this month.`
          : `You have ${left} partner-price ${left === 1 ? 'can' : 'cans'} left this month.`,
      }
    }
  }

  if (a.stash_code) return { ok: true, code: a.stash_code as string }

  const off = Math.round((retailPerCan - price.per_can) * 100) / 100
  if (!(off > 0)) return { ok: false, error: 'The partner price is not set up yet.', status: 503 }
  if (!shopifyAdminReady()) return { ok: false, error: 'The partner shop is not available yet.', status: 503 }

  const productId = await getProductGid(POUCH_HANDLE)
  if (!productId) return { ok: false, error: 'The partner shop is not available yet.', status: 503 }
  const code = `${a.code as string}-${randomBytes(4).toString('hex').toUpperCase()}`
  const made = await createPartnerStashCode({ code, amountOffPerCan: off, productId })
  await sql`UPDATE affiliates SET stash_code = ${made.code}, stash_discount_id = ${made.discountId} WHERE id = ${id}`
  return { ok: true, code: made.code }
}
