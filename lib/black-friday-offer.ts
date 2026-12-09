import type { Cart } from './types'

export const POUCH_PRODUCT_ID = 'gid://shopify/Product/7582527914055'
export const STANDARD_SUB_PLANS = ['gid://shopify/SellingPlan/3231252551', 'gid://shopify/SellingPlan/3231350855']

export const BLACK_FRIDAY_END = Date.parse('2026-12-01T00:00:00-05:00')
export const POUCH_SINGLE_VARIANTS = ['42894249623623', '42894249656391', '42894249689159'].map(id => `gid://shopify/ProductVariant/${id}`)

// The verified offer prices include quantity savings and the approved 35% offer.
// Percentage codes retain the full percentage calculation. Shopify rounds its
// discount allocation per can to cents; these are the verified Storefront API
// unit totals. Do not add rounding to dimes or round sale prices down ourselves.
export const ONCE_BF_TIERS = [
  { min: 20, price: 7.80, code: 'BF2026-ONCE35-20' },
  { min: 10, price: 8.12, code: 'BF2026-ONCE35-10' },
  { min: 5, price: 8.45, code: 'BF2026-ONCE35-5' },
  { min: 2, price: 9.10, code: 'BF2026-ONCE35-2' },
  { min: 1, price: 9.75, code: 'BF2026-ONCE35' },
] as const
export const SUB_BF_TIERS = [
  { min: 20, price: 6.00, code: 'BF2026-FIRST50-20' },
  { min: 10, price: 6.25, code: 'BF2026-FIRST50-10' },
  { min: 5, price: 6.50, code: 'BF2026-FIRST50-5' },
  { min: 2, price: 7.00, code: 'BF2026-FIRST50-2' },
] as const
export function blackFridayActive(now = Date.now()) { return now >= Date.parse('2026-11-17T00:00:00-05:00') && now < BLACK_FRIDAY_END }
export function onceBlackFridayTier(count: number) { return ONCE_BF_TIERS.find(tier => count >= tier.min) ?? ONCE_BF_TIERS[4] }
export function onceSalePerCan(count: number, regular: number, now = Date.now()) { return blackFridayActive(now) ? onceBlackFridayTier(count).price : regular }
export function subscriptionBlackFridayTier(count: number) { return SUB_BF_TIERS.find(tier => count >= tier.min) }
export function subscriptionSalePerCan(count: number, regular: number, now = Date.now()) { return blackFridayActive(now) ? subscriptionBlackFridayTier(count)?.price ?? regular : regular }
const standardSubscription = (line: Cart['lines']['nodes'][number]) => POUCH_SINGLE_VARIANTS.includes(line.merchandise.id) && STANDARD_SUB_PLANS.includes(line.sellingPlanAllocation?.sellingPlan.id ?? '')
export function blackFridayPlanUpdates(cart: Cart, now = Date.now()) {
  if (!blackFridayActive(now)) return []
  const lines = cart.lines.nodes.filter(standardSubscription)
  const count = lines.reduce((sum, line) => sum + line.quantity, 0)
  const sellingPlanId = STANDARD_SUB_PLANS[count >= 5 ? 1 : 0]
  return lines.filter(line => line.sellingPlanAllocation?.sellingPlan.id !== sellingPlanId).map(line => ({ id: line.id, sellingPlanId }))
}
/** Shopify applies the campaign automatically to all customers. */
export function blackFridayCartCodes(cart: Cart, requested = cart.discountCodes.map(item => item.code), now = Date.now()) {
  const other = requested.filter(code => !/^BF2026-(?:ONCE35|FIRST50)(?:-\d+)?$/i.test(code) && !/^ONCEVOL5?$/i.test(code))
  if (blackFridayActive(now)) return [...new Set(other)]
  // After the campaign, restore regular box pricing, including carts which no
  // longer carry a legacy BF code. The temporary automatic volume offers expire.
  const count = cart.lines.nodes.reduce((sum, line) => sum + (!line.sellingPlanAllocation && POUCH_SINGLE_VARIANTS.includes(line.merchandise.id) ? line.quantity : 0), 0)
  const volume = count >= 5 ? 'ONCEVOL5' : count >= 2 ? 'ONCEVOL' : null
  return [...new Set([...other, ...(volume ? [volume] : [])])]
}
