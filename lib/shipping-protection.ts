import type { Cart, CartLine, CartLineNode, Product, ProductVariant } from './types'

// Approved and published by the user on October 28, 2026. Offered as an unlisted service.
export const SHIPPING_PROTECTION = {
  productId: 'gid://shopify/Product/9124535533639',
  variantId: 'gid://shopify/ProductVariant/49905605738567',
  handle: 'motion-shipping-protection',
  priceCents: 599,
  currency: 'USD',
} as const

export function isProtectionLine(line: CartLineNode): boolean {
  return line.merchandise.id === SHIPPING_PROTECTION.variantId ||
    line.merchandise.product.handle === SHIPPING_PROTECTION.handle
}

export function protectionVariant(product: Product | null): ProductVariant | null {
  if (product?.id !== SHIPPING_PROTECTION.productId || product.sellingPlanGroups.nodes.length) return null
  const variant = product.variants.nodes.find(item => item.id === SHIPPING_PROTECTION.variantId)
  return variant?.availableForSale && variant.requiresShipping === false &&
    variant.price.currencyCode === SHIPPING_PROTECTION.currency &&
    Math.round(Number(variant.price.amount) * 100) === SHIPPING_PROTECTION.priceCents ? variant : null
}

export function protectionState(cart: Cart) {
  const protection = cart.lines.nodes.filter(isProtectionLine)
  const items = cart.lines.nodes.filter(line => !isProtectionLine(line))
  const eligible = cart.cost.totalAmount.currencyCode === SHIPPING_PROTECTION.currency &&
    items.some(line => line.merchandise.requiresShipping === true)
  const valid = !protection.length || (eligible && protection.length === 1 &&
    protection[0].quantity === 1 && !protection[0].sellingPlanAllocation &&
    protection[0].merchandise.id === SHIPPING_PROTECTION.variantId &&
    protection[0].cost.totalAmount?.currencyCode === SHIPPING_PROTECTION.currency &&
    Math.round(Number(protection[0].cost.totalAmount?.amount) * 100) === SHIPPING_PROTECTION.priceCents)
  return { protection, items, eligible, valid, selected: protection.length > 0 }
}

export function protectionCartLine(): CartLine {
  return { merchandiseId: SHIPPING_PROTECTION.variantId, quantity: 1, attributes: [
    { key: 'Service', value: 'MOTION shipping protection' },
    { key: 'Coverage', value: 'Lost, stolen, or damaged shipments' },
    { key: 'Applies to', value: 'This order only. Does not renew.' },
  ] }
}

/** Remove the service in the same request when removing the final shippable item. */
export function removalLineIds(cart: Cart, removedId: string): string[] {
  const remaining = cart.lines.nodes.filter(line => line.id !== removedId && !isProtectionLine(line))
  return remaining.some(line => line.merchandise.requiresShipping === true) ? [removedId] :
    [...new Set([removedId, ...cart.lines.nodes.filter(isProtectionLine).map(line => line.id)])]
}
