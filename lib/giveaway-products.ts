import { SHIPPING_PROTECTION } from './shipping-protection'

/** These match the catalog used by the capsules and merch storefront pages. */
export const CAPSULE_PRODUCT_HANDLE = 'motion-limitless-capsules-150ct'
export const MERCH_COLLECTION_HANDLE = process.env.NEXT_PUBLIC_SHOPIFY_MERCH_COLLECTION ?? 'merch'
export const STICKER_COLLECTION_HANDLE = 'stickers'

export interface GiveawayCatalog {
  capsuleProductId: string
  merchProductIds: string[]
}

interface ShopifyMoneySet { shop_money?: { amount?: string } }
export interface GiveawayOrderLine {
  product_id?: string | number | null
  gift_card?: boolean
  quantity?: number
  price?: string
  price_set?: ShopifyMoneySet
  total_discount?: string
  discount_allocations?: { amount?: string; amount_set?: ShopifyMoneySet }[]
  tax_lines?: { price?: string; price_set?: ShopifyMoneySet }[]
  selling_plan_allocation?: unknown
  selling_plan?: unknown
  selling_plan_id?: string | number | null
}

export const isSubscriptionLine = (line: GiveawayOrderLine) =>
  productId(line.product_id) !== productId(SHIPPING_PROTECTION.productId) &&
  !line.gift_card && (line.selling_plan_id != null || line.selling_plan_allocation != null || line.selling_plan != null)

const productId = (id: string | number | null | undefined) => String(id ?? '').split('/').pop()!
const cents = (value: string | undefined) => {
  if (value == null || value.trim() === '' || !Number.isFinite(Number(value)) || Number(value) < 0)
    throw new Error('Order line requires a valid monetary amount')
  return Math.round(Number(value) * 100)
}

/** Keep subscription spend separate from purchases that require an earlier subscription.
 * Sum discounted lines in cents before flooring dollars; one-time pouches and fees stay out. */
export function giveawayOrderSpend(lines: GiveawayOrderLine[], catalog: GiveawayCatalog, taxesIncluded = false) {
  if (!Array.isArray(lines) || !lines.length) throw new Error('Order requires line items to determine eligibility')
  const eligibleProducts = new Set([catalog.capsuleProductId, ...catalog.merchProductIds].map(productId))
  let subscriptionCents = 0
  let subscriberProductCents = 0
  for (const line of lines) {
    if (productId(line.product_id) === productId(SHIPPING_PROTECTION.productId)) continue
    if (line.gift_card || (!isSubscriptionLine(line) && !eligibleProducts.has(productId(line.product_id)))) continue
    if (!Number.isInteger(line.quantity) || line.quantity! < 1) throw new Error('Order line requires a valid quantity')
    const gross = cents(line.price_set?.shop_money?.amount ?? line.price) * line.quantity!
    const discount = line.discount_allocations?.length
      ? line.discount_allocations.reduce((sum, allocation) => sum + cents(allocation.amount_set?.shop_money?.amount ?? allocation.amount), 0)
      : cents(line.total_discount ?? '0')
    const includedTax = taxesIncluded
      ? (line.tax_lines ?? []).reduce((sum, tax) => sum + cents(tax.price_set?.shop_money?.amount ?? tax.price), 0)
      : 0
    const net = Math.max(0, gross - discount - includedTax)
    if (isSubscriptionLine(line)) subscriptionCents += net
    else subscriberProductCents += net
  }
  return {
    subscriptionSubtotal: subscriptionCents / 100,
    subscriberProductSubtotal: subscriberProductCents / 100,
    isSubscription: lines.some(isSubscriptionLine),
  }
}
