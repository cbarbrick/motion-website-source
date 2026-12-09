import type { Cart } from './types'
import { isProtectionLine } from './shipping-protection'
import { getMerchPreorder } from './merch-preorders'

export type CheckoutEntryReminderKind = 'merch-only' | 'one-time-pouches'

const POUCH_HANDLE = process.env.NEXT_PUBLIC_SHOPIFY_PRODUCT_HANDLE ?? 'motion-limitless-pouches'
const STICKER_HANDLES = ['motion-sticker-pack', 'motion-is-for-lovers-sticker-pack', 'motion-mafia-sticker-pack']

/** A cart cannot establish whether the shopper subscribed in an earlier order. */
export function checkoutEntryReminder(cart: Cart, merchHandles: readonly string[]): CheckoutEntryReminderKind | null {
  const items = cart.lines.nodes.filter(line => line.quantity > 0 && !isProtectionLine(line))
  if (!items.length || items.some(line => line.sellingPlanAllocation)) return null
  const merch = new Set([...merchHandles, ...STICKER_HANDLES])
  const kinds = items.map(line => {
    const handle = line.merchandise.product.handle ?? ''
    if (handle === POUCH_HANDLE) return 'pouches'
    if (merch.has(handle) || getMerchPreorder(handle)) return 'merch'
    return 'other'
  })
  if (kinds.every(kind => kind === 'merch')) return 'merch-only'
  // Also explain one-time cans in a mixed merch/pouch cart without a subscription.
  if (kinds.includes('pouches') && !kinds.includes('other')) return 'one-time-pouches'
  return null
}
