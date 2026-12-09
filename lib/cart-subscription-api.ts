import type { Cart, Product } from './types'
import { getCart, getProduct, updateCartPurchaseModes } from './shopify'
import { cartSubscriptionSnapshot, subscriptionUpgrade, subscriptionUpgradeConfirmed, type SubscriptionUpgrade } from './cart-subscription'

export async function subscribeCartPouches(reviewed: Cart, quote: SubscriptionUpgrade): Promise<Cart> {
  let current: Cart | null, product: Product | null
  try { [current, product] = await Promise.all([getCart(reviewed.id), getProduct('motion-limitless-pouches')]) }
  catch { throw new Error('We couldn’t load your subscription options. Refresh your cart to try again.') }
  if (!current || !product) throw new Error('We couldn’t load your subscription options. Refresh your cart to try again.')
  if (cartSubscriptionSnapshot(current) !== cartSubscriptionSnapshot(reviewed)) throw new Error('Your cart changed. Refresh and review it before subscribing.')
  const confirmed = subscriptionUpgrade(current, product)
  if (!confirmed || JSON.stringify(confirmed) !== JSON.stringify(quote)) throw new Error('Your subscription terms changed. Refresh and review them before subscribing.')
  let next: Cart
  try { next = await updateCartPurchaseModes(current.id, confirmed.updates) }
  catch { throw new Error('We couldn’t confirm your subscription change. Refresh your cart to review it before continuing.') }
  if (!subscriptionUpgradeConfirmed(current, next, confirmed)) throw new Error('We couldn’t confirm all your cans were converted. Refresh your cart to review the purchase modes.')
  return next
}
