// Removed from sale at the owner's request on October 27, 2026.
// Shopify products are archived too; this prevents stale catalog data from
// exposing their cards or direct product pages. Preorder designs are separate.
export const RETIRED_MERCH_HANDLES = [
  'short-sleeve-t-shirt',
  'short-sleeve-t-shirt-1',
  'unisex-hoodie',
  'muscle-shirt',
  'cuffed-beanie',
  'lightweight-quarter-zip-pullover',
  'unisex-premium-sweatshirt',
  'all-over-print-unisex-athletic-long-shorts',
  'short-sleeve-t-shirt-3',
  'short-sleeve-t-shirt-2',
  'short-sleeve-t-shirt-4',
  'unisex-hoodie-1',
  'unisex-premium-sweatshirt-1',
  'trucker-cap-1',
  'cuffed-beanie-1',
] as const

const retiredMerch = new Set<string>(RETIRED_MERCH_HANDLES)

export function isRetiredMerch(handle: string): boolean {
  return retiredMerch.has(handle)
}
