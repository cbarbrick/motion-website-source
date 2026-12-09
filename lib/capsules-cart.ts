import type { ProductVariant, SellingPlan } from './types'
import { createCart, addToCart, applyDiscountCodes } from './shopify'
import { CAPSULE_FIRST_ORDER_CODE, capsulePricing } from './capsules'

/** A failed offer must lead to cart review, never an unexpected checkout total. */
export async function prepareCapsuleOrder(
  cartId: string | null,
  variant: ProductVariant,
  quantity: number,
  sellingPlan: SellingPlan | null,
) {
  if (!variant.availableForSale) throw new Error('These capsules are currently unavailable.')
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 3) throw new Error('Choose 1, 2, or 3 bottles.')
  if (sellingPlan && capsulePricing(variant, sellingPlan).subscription === null) {
    throw new Error('This subscription is unavailable. Choose a one-time purchase.')
  }
  const lines = [{
    merchandiseId: variant.id,
    quantity,
    ...(sellingPlan ? { sellingPlanId: sellingPlan.id } : {}),
  }]
  let cart = cartId ? await addToCart(cartId, lines) : await createCart(lines)
  if (!sellingPlan) return { cart, offerApplied: true }
  const existingOffers = cart.discountCodes.filter(item => item.applicable).map(item => item.code.toUpperCase())
  const codes = [...new Set([...cart.discountCodes.map(item => item.code), CAPSULE_FIRST_ORDER_CODE])]
  try {
    const discounted = await applyDiscountCodes(cart.id, codes)
    if (discounted?.id && discounted.checkoutUrl) cart = discounted
    else return { cart, offerApplied: false }
    const appliedCodes = new Set(cart.discountCodes.filter(item => item.applicable).map(item => item.code.toUpperCase()))
    return { cart, offerApplied: appliedCodes.has(CAPSULE_FIRST_ORDER_CODE) && existingOffers.every(code => appliedCodes.has(code)) }
  } catch {
    return { cart, offerApplied: false }
  }
}
