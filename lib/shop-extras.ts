import type { Cart, CartLine, MoneyV2, ProductVariant } from './types'
import { subscriptionSalePerCan, STANDARD_SUB_PLANS } from './black-friday-offer'
import { PLAN_A_ID } from './buybox-v2'
import { SHOP_FLAVORS } from './shop-flavors'
import { getCart, addToExistingCart, createCart } from './shopify'

export const SHOP_EXTRA_HANDLES = [
  'preorder-washed-charcoal-zip-hoodie',
  'preorder-forest-camo-trucker',
  'motion-is-for-lovers-sticker-pack',
  'motion-mafia-sticker-pack',
]

export function pouchExtras(variants: ProductVariant[]) {
  return SHOP_FLAVORS.flatMap(flavor => {
    const variant = variants.find(item => item.availableForSale && item.selectedOptions.some(option =>
      option.value.toLowerCase().includes(flavor.label.toLowerCase()) && /\b1 can\b/i.test(option.value)))
    const plan = variant?.sellingPlanAllocations?.nodes.find(item => item.sellingPlan.id === PLAN_A_ID)
    const first = plan?.priceAdjustments[0]?.price
    const renewal = plan?.priceAdjustments[1]?.price
    // Offer only the existing, verified subscription allocation. No invented price or plan.
    if (!variant || !first || !renewal || first.currencyCode !== renewal.currencyCode ||
      ![first, renewal].every(price => Number.isFinite(Number(price.amount)) && Number(price.amount) > 0)) return []
    const boxPrice = (price: MoneyV2): MoneyV2 => ({ ...price, amount: (Math.round(Number(price.amount) * 100) * 3 / 100).toFixed(2) })
    return [{ flavor, variant, first: boxPrice({ ...first, amount: String(subscriptionSalePerCan(3, Number(first.amount))) }), renewal: boxPrice(renewal),
      line: { merchandiseId: variant.id, quantity: 3, sellingPlanId: PLAN_A_ID } satisfies CartLine }]
  })
}

function quantity(cart: Cart | null, requested: CartLine) {
  return cart?.lines.nodes.reduce((sum, line) => sum + (line.merchandise.id === requested.merchandiseId &&
    ((line.sellingPlanAllocation?.sellingPlan.id ?? null) === (requested.sellingPlanId ?? null) || (STANDARD_SUB_PLANS.includes(line.sellingPlanAllocation?.sellingPlan.id ?? '') && STANDARD_SUB_PLANS.includes(requested.sellingPlanId ?? ''))) ? line.quantity : 0), 0) ?? 0
}

/** Read first so an uncertain cart lookup cannot replace the customer's saved order. */
export async function addShopExtras(cartId: string | null, lines: CartLine[]) {
  if (!lines.length || lines.some(line => !Number.isSafeInteger(line.quantity) || line.quantity < 1)) {
    throw new Error('Choose an available item to add.')
  }
  const before = cartId ? await getCart(cartId) : null
  const cart = before ? await addToExistingCart(before.id, lines) : await createCart(lines)
  const complete = lines.every(line => quantity(cart, line) - quantity(before, line) >= line.quantity)
  return { cart, complete, before }
}
