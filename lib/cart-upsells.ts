import type { Cart, Product, ProductVariant } from './types'
import { getMerchPreorder } from './merch-preorders'
import { merchCartLine } from './merch-preorder-terms'

export type UpsellSelection = { product: Product; variant: ProductVariant }

export function selectedUpsells(products: Product[], variantIds: Record<string, string>): UpsellSelection[] {
  return products.flatMap(product => {
    const chosen = variantIds[product.id]
    const variant = product.variants.nodes.find(item => item.availableForSale && (!chosen || item.id === chosen))
    return variant ? [{ product, variant }] : []
  })
}

export function upsellCartLines(selections: UpsellSelection[]) {
  if (!selections.length || new Set(selections.map(item => item.variant.id)).size !== selections.length) {
    throw new Error('Choose available items to add.')
  }
  return selections.map(({ product, variant }) => {
    if (!product.variants.nodes.some(item => item.id === variant.id && item.availableForSale)) {
      throw new Error('That option is no longer available.')
    }
    return merchCartLine(variant.id, Boolean(getMerchPreorder(product.handle)))
  })
}

export function upsellQuantity(cart: Cart, variantId: string) {
  return cart.lines.nodes.reduce((sum, line) => sum + (line.merchandise.id === variantId && !line.sellingPlanAllocation ? line.quantity : 0), 0)
}

/** Shopify can cap quantities without a user error. Confirm the returned cart before reporting success. */
export function confirmedUpsells(before: Cart, after: Cart, selections: UpsellSelection[]) {
  return selections.filter(({ variant }) => upsellQuantity(after, variant.id) > upsellQuantity(before, variant.id))
}
