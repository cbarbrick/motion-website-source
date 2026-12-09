import type { Cart } from './types'

/** Keep Shopify's cart/session URL and request its standard checkout instead of automatic Shop Pay. */
export function standardCheckoutUrl(checkoutUrl: string): string {
  try {
    const url = new URL(checkoutUrl)
    if (url.protocol !== 'https:') return checkoutUrl
    url.searchParams.set('skip_shop_pay', 'true')
    if (url.searchParams.get('payment') === 'shop_pay') url.searchParams.delete('payment')
    return url.toString()
  } catch {
    return checkoutUrl
  }
}

/** Open Shopify's information step directly; Shopify still determines discount eligibility. */
export function checkoutUrlForCart(cart: Cart): string {
  return standardCheckoutUrl(cart.checkoutUrl)
}
