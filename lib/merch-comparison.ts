import type { MoneyV2 } from './types'

/** The same owner-approved regular-price reference used on the merch product pages. */
export function merchRegularCents(price: MoneyV2, isGiftCard = false): number | null {
  const amount = Number(price.amount)
  if (isGiftCard || price.currencyCode !== 'USD' || !price.amount.trim() || !Number.isFinite(amount) || amount <= 0) return null
  return Math.round(amount * 100) * 2
}
