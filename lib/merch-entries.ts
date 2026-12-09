import { giveawayOn, subscriptionEntryBreakdown } from './campaign'
import type { MoneyV2 } from './types'

/** Display estimate only. Actual awards also require subscriber eligibility and final discounts. */
export function merchEntryEstimate(price: MoneyV2, maxPrice = price, now = new Date()) {
  const amount = Number(price.amount)
  const maximum = Number(maxPrice.amount)
  if (!giveawayOn(now) || price.currencyCode !== 'USD' || maxPrice.currencyCode !== 'USD'
    || !price.amount.trim() || !maxPrice.amount.trim() || !Number.isFinite(amount)
    || !Number.isFinite(maximum) || amount <= 0 || maximum < amount) return null
  const breakdown = subscriptionEntryBreakdown(amount, now)
  return {
    ...breakdown,
    amount,
    from: subscriptionEntryBreakdown(maximum, now).totalEntries !== breakdown.totalEntries,
  }
}
