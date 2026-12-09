import type { MerchPreorder } from './merch-preorders'
import { PREORDER_SIZES } from './merch-preorder-terms'

export interface PreorderPricing {
  amount: string
  twoXLAmount: string
  reference: string
  estimated: boolean
}

// Owner-approved merchandise prices, including the November 24, 2026 release.
// These are the import/display defaults; connected Shopify variant prices take precedence.
const approvedPrices: Record<string, string> = {
  'preorder-blackout-long-sleeve': '40.00',
  'preorder-black-blue-quarter-zip': '65.00',
  'preorder-washed-charcoal-shorts': '50.00',
  'preorder-contrast-collar-polo': '45.00',
  'preorder-blackout-polo': '40.00',
  'preorder-black-blue-tracksuit': '100.00',
  'preorder-black-golf-pants': '50.00',
  'preorder-blackout-always-forward-tee': '35.00',
  'preorder-crossbody-pouch': '30.00',
  'preorder-black-knit-beanie': '20.00',
  'preorder-washed-charcoal-zip-hoodie': '55.00',
  'preorder-washed-vertical-logo-joggers': '45.00',
  'preorder-washed-blue-logo-joggers': '45.00',
  'preorder-number-three-jersey': '35.00',
  'preorder-heritage-duffel': '55.00',
  'preorder-travel-duffel': '55.00',
}

const estimatedPrices: Record<string, [string, string]> = {
  'preorder-black-hooded-jacket': ['49.99', 'Outerwear above the hoodie price tier'],
}

function confirmedPreorderPrice(product: Pick<MerchPreorder, 'handle' | 'category'>): string | undefined {
  return approvedPrices[product.handle]
    ?? (product.category === 'Headwear' ? '30.00'
      : product.handle.endsWith('-hoodie') ? '45.00'
        : product.handle.endsWith('-tee') ? '30.00' : undefined)
}

// Catalog-matched prices are not owner-confirmed prices for this launch.
export function hasConfirmedPreorderPrice(product: Pick<MerchPreorder, 'handle' | 'category'>): boolean {
  return confirmedPreorderPrice(product) !== undefined
}

export function preorderPricing(product: Pick<MerchPreorder, 'handle' | 'category'>): PreorderPricing {
  const approved = confirmedPreorderPrice(product)
  if (approved) return {
    amount: approved, twoXLAmount: approved,
    reference: 'Owner-approved retail price', estimated: false,
  }
  const estimate = estimatedPrices[product.handle]
  if (estimate) return { amount: estimate[0], twoXLAmount: estimate[0], reference: estimate[1], estimated: true }
  throw new Error(`Missing preorder price: ${product.handle}`)
}

export function preorderVariants(product: Pick<MerchPreorder, 'handle' | 'category'>) {
  const price = preorderPricing(product)
  return (product.category === 'Apparel' ? [...PREORDER_SIZES] : ['One size']).map(size => ({
    size,
    amount: size === '2XL' ? price.twoXLAmount : price.amount,
  }))
}

export function preorderPriceLabel(product: Pick<MerchPreorder, 'handle' | 'category'>) {
  const price = preorderPricing(product)
  return `${price.amount !== price.twoXLAmount ? 'From ' : ''}$${price.amount}`
}
