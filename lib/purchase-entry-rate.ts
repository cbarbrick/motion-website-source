import 'server-only'
import history from './data/giveaway-historical-rates.json' with { type: 'json' }
import { GIVEAWAY_START, GIVEAWAY_END, SUBSCRIPTION_ENTRIES_PER_DOLLAR } from './campaign'

export const FIFTY_ENTRY_START = '2026-11-02T17:40:27.161-05:00'
const historicalRates: Readonly<Record<string, number>> = history.rates
export type PurchaseRateResolver = (order: { id: string; createdAt: string }) => number

/** Rates apply to purchase time, never lookup time. Historical awards are not rewritten. */
export const purchaseEntryRate: PurchaseRateResolver = order => {
  const time = Date.parse(order.createdAt)
  if (!Number.isFinite(time)) throw new Error('Invalid purchase date')
  if (time < Date.parse(GIVEAWAY_START) || time > Date.parse(GIVEAWAY_END)) return 0
  if (time >= Date.parse(FIFTY_ENTRY_START)) return SUBSCRIPTION_ENTRIES_PER_DOLLAR
  const rate = historicalRates[order.id]
  if (![5, 10, 25].includes(rate)) throw new Error('Historical purchase rate requires review')
  return rate
}
