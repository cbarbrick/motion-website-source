import type { CartLine, CartLineNode, ProductVariant } from './types'

export const MAFIA_MERCH_CHOICES = ['T-shirt', 'Hat'] as const
export type MafiaMerchChoice = typeof MAFIA_MERCH_CHOICES[number]

export function mafiaShirtSize(variant: ProductVariant): string | undefined {
  return variant.selectedOptions.find(option => option.name === 'Shirt size' || option.name === 'Size')?.value
}

export function mafiaMerchChoice(variant: ProductVariant): MafiaMerchChoice | null {
  const choice = variant.selectedOptions.find(option => option.name === 'Merch choice')?.value
  if (choice === 'T-shirt' || choice === 'Hat') return choice
  // Existing boxes have only Shirt size. They must never stand in for a hat.
  if (!choice && mafiaShirtSize(variant)) return 'T-shirt'
  return null
}

export function mafiaShirtSizes(variants: ProductVariant[]): string[] {
  return [...new Set(variants.filter(variant => mafiaMerchChoice(variant) === 'T-shirt')
    .map(mafiaShirtSize).filter((size): size is string => Boolean(size)))]
}

export function resolveMafiaVariant(variants: ProductVariant[], choice: MafiaMerchChoice | null, size: string): ProductVariant | null {
  if (!choice || (choice === 'T-shirt' && !size)) return null
  return variants.find(variant => mafiaMerchChoice(variant) === choice
    && (choice === 'Hat' || mafiaShirtSize(variant) === size)) ?? null
}

/** Explicit fulfillment properties also appear on Shopify checkout and the order. */
export function mafiaCartLine(variant: ProductVariant): CartLine {
  const choice = mafiaMerchChoice(variant)
  const size = mafiaShirtSize(variant)
  if (!choice || (choice === 'T-shirt' && !size)) throw new Error('Choose your Mafia merchandise first.')
  return {
    merchandiseId: variant.id,
    quantity: 1,
    attributes: [
      { key: 'Merch choice', value: choice },
      ...(choice === 'T-shirt' ? [{ key: 'Shirt size', value: size! }] : []),
    ],
  }
}

export function mafiaCartSelection(line: CartLineNode): string | null {
  if (line.merchandise.product.handle !== 'motion-mafia-box') return null
  const choice = line.attributes?.find(attribute => attribute.key === 'Merch choice')?.value
  if (choice === 'Hat') return 'Hat'
  if (choice !== 'T-shirt') return null
  const size = line.attributes?.find(attribute => attribute.key === 'Shirt size')?.value
  return size ? `T-shirt · ${size}` : 'T-shirt'
}
