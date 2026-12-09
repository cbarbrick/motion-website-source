import { GIVEAWAY_START, GIVEAWAY_END } from './campaign'
import { purchaseEntryRate, type PurchaseRateResolver } from './purchase-entry-rate'
import { SHIPPING_PROTECTION } from './shipping-protection'
import { giveawayEmailIdentity } from './giveaway-email'

export type EntryPurchaseLine = {
  id: string
  productId: string | null
  subscription: boolean
  giftCard: boolean
  quantity: number
  /** Current line total, after all discounts/refunded quantities, before tax. */
  netCents: number
  currency: string
}
export type EntryPurchase = {
  id: string
  email: string
  createdAt: string
  cancelled: boolean
  test: boolean
  paymentStatus: string
  lines: EntryPurchaseLine[]
}
export type PurchaseEntryEstimate =
  | { status: 'available'; source: 'shopify'; entries: number; eligibleSpend: number;
      orderCount: number; rateBreakdown: { entriesPerDollar: number; entries: number; orderCount: number }[]; subscriberSince: string | null;
      updatedAt: string }
  | { status: 'not_configured' | 'unavailable'; source: 'shopify' }

const protectionId = SHIPPING_PROTECTION.productId.split('/').at(-1)
const productLine = (line: EntryPurchaseLine) => !line.giftCard && line.productId?.split('/').at(-1) !== protectionId

/** Display estimates only. Never changes the official ledger or eligibility. */
export function estimatePurchaseEntries(verifiedEmail: string, purchases: EntryPurchase[], now = new Date(), rateForPurchase: PurchaseRateResolver = purchaseEntryRate): PurchaseEntryEstimate {
  const owner = giveawayEmailIdentity(verifiedEmail)
  if (!owner) throw new Error('Verified owner required')
  const seen = new Set<string>()
  const paid = purchases.filter(order => {
    if (giveawayEmailIdentity(order.email) !== owner) return false
    if (!order.id || seen.has(order.id)) throw new Error('Ambiguous order history')
    seen.add(order.id)
    if (!Number.isFinite(Date.parse(order.createdAt))) throw new Error('Invalid purchase date')
    return !order.test && !order.cancelled && Date.parse(order.createdAt) <= now.getTime()
      && ['PAID', 'PARTIALLY_REFUNDED'].includes(order.paymentStatus)
  })
  for (const order of paid) {
    if (!order.lines.length) throw new Error('Incomplete order')
    const lines = new Set<string>()
    for (const line of order.lines) {
      if (!line.id || lines.has(line.id) || !Number.isSafeInteger(line.quantity) || line.quantity < 0
        || !Number.isSafeInteger(line.netCents) || line.netCents < 0) throw new Error('Invalid purchase line')
      lines.add(line.id)
    }
  }
  const firstSubscription = paid.filter(order => order.lines.some(line => productLine(line) && line.subscription && line.quantity > 0))
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))[0]
  let entries = 0, cents = 0, count = 0
  const rates = new Map<number, { entriesPerDollar: number; entries: number; orderCount: number }>()
  if (firstSubscription) for (const order of paid) {
    const time = Date.parse(order.createdAt)
    if (time < Date.parse(firstSubscription.createdAt) || time < Date.parse(GIVEAWAY_START) || time > Date.parse(GIVEAWAY_END)) continue
    let orderCents = 0
    for (const line of order.lines) {
      if (!productLine(line) || line.quantity === 0) continue
      if (line.currency !== 'USD') throw new Error('Unsupported purchase currency')
      orderCents += line.netCents
    }
    if (!Number.isSafeInteger(orderCents)) throw new Error('Invalid purchase total')
    // Floor once per paid order, including all products in the subscription cart.
    const rate = rateForPurchase(order)
    if (![5, 10, 25, 50].includes(rate)) throw new Error('Invalid purchase rate')
    const orderEntries = Math.floor(orderCents / 100) * rate
    entries += orderEntries
    cents += orderCents
    if (orderCents > 0) {
      count++
      const group = rates.get(rate) ?? { entriesPerDollar: rate, entries: 0, orderCount: 0 }
      group.entries += orderEntries
      group.orderCount++
      rates.set(rate, group)
    }
  }
  if (!Number.isSafeInteger(entries) || !Number.isSafeInteger(cents)) throw new Error('Invalid estimate')
  return { status: 'available', source: 'shopify', entries, eligibleSpend: cents / 100,
    orderCount: count, rateBreakdown: [...rates.values()].sort((a, b) => a.entriesPerDollar - b.entriesPerDollar),
    subscriberSince: firstSubscription?.createdAt ?? null, updatedAt: now.toISOString() }
}
