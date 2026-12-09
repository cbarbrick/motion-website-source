import type { Cart, CartLineNode } from './types'
import { subscriptionEntries } from './campaign'
import { isProtectionLine } from './shipping-protection'

/** Shopify's discounted line total is authoritative. Fallback supports older saved fixtures. */
export function cartLineCents(line: CartLineNode): number {
  const total = line.cost.totalAmount?.amount
  if (total !== undefined) return Math.max(0, Math.round(Number(total) * 100))
  return Math.max(0, Math.round(Number(line.cost.subtotalAmount.amount) * 100) -
    line.discountAllocations.reduce((sum, discount) => sum + Math.round(Number(discount.discountedAmount.amount) * 100), 0))
}

/** An anonymous cart cannot prove a prior subscription; keep that estimate conditional. */
export function cartEntryEstimate(cart: Cart, _merchHandles: readonly string[], now: Date) {
  let subscriptionCents = 0
  let conditionalCents = 0
  const isGiftCard = (line: CartLineNode) => line.merchandise.product.isGiftCard === true || line.merchandise.product.handle === 'gift-card'
  const hasSubscription = cart.lines.nodes.some(line => !isProtectionLine(line) && !isGiftCard(line) && Boolean(line.sellingPlanAllocation))
  const usd = cart.cost.totalAmount.currencyCode === 'USD' && cart.lines.nodes.every(line =>
    line.cost.subtotalAmount.currencyCode === 'USD' && (!line.cost.totalAmount || line.cost.totalAmount.currencyCode === 'USD'))
  for (const line of cart.lines.nodes) {
    if (isProtectionLine(line) || isGiftCard(line)) continue
    const cents = cartLineCents(line)
    if (!Number.isFinite(cents)) return null
    if (line.sellingPlanAllocation) subscriptionCents += cents
    else conditionalCents += cents
  }
  if (!usd) return null
  const eligibleSubtotal = (subscriptionCents + (hasSubscription ? conditionalCents : 0)) / 100
  return {
    hasSubscription,
    eligibleSubtotal,
    entries: subscriptionEntries(eligibleSubtotal, now),
    subscriberEntries: subscriptionEntries((subscriptionCents + conditionalCents) / 100, now),
    conditionalSubtotal: conditionalCents / 100,
  }
}
