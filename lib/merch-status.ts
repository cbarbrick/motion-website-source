// Keep the existing limited-stock exceptions; all other merch is labeled preorder.
export function merchStatusLabel(handle: string, availableForSale?: boolean): 'Preorder' | 'Low stock' | 'Limited stock' | 'Sold out' {
  if (availableForSale === false) return 'Sold out'
  if (handle === 'preorder-crossbody-pouch') return 'Low stock'
  if (handle === 'motion-mafia-box') return 'Limited stock'
  return 'Preorder'
}
