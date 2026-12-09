import type { Cart, CartLineNode, Product, ProductVariant } from './types'
import { POUCH_PRODUCT_ID, POUCH_SINGLE_VARIANTS, STANDARD_SUB_PLANS, blackFridayActive, subscriptionBlackFridayTier } from './black-friday-offer'

export function isPouchLine(line: CartLineNode) {
  return line.merchandise.product.id === POUCH_PRODUCT_ID || line.merchandise.product.handle === 'motion-limitless-pouches'
}

function variantContents(variant: Pick<ProductVariant, 'title'> | undefined) {
  const match = variant?.title.match(/^(Blue Raspberry|Mint|Mango)\s*-\s*(1|2|3|5) Cans?$/i)
  return match ? { flavor: match[1].toLowerCase(), cans: Number(match[2]) } : null
}

export function cartSubscriptionSnapshot(cart: Cart) {
  return JSON.stringify(cart.lines.nodes.map(line => ({
    id: line.id, variant: line.merchandise.id, quantity: line.quantity,
    plan: line.sellingPlanAllocation?.sellingPlan.id ?? null, attributes: line.attributes ?? [],
  })).sort((a, b) => a.id.localeCompare(b.id)))
}

export type SubscriptionUpgrade = {
  count: number
  renewalCents: number
  firstDeliveryCents: number | null
  currency: string
  renewalPerVariant: Record<string, number>
  updates: { id: string; merchandiseId: string; quantity: number; sellingPlanId: string }[]
}

/** A pack becomes the same number and flavor of single cans, using the real monthly allocation. */
export function subscriptionUpgrade(cart: Cart, product: Product, now = Date.now()): SubscriptionUpgrade | null {
  const targets = cart.lines.nodes.filter(line => isPouchLine(line) && !line.sellingPlanAllocation)
  if (!targets.length) return null
  if (Number.isSafeInteger(cart.totalQuantity) && cart.lines.nodes.reduce((sum, line) => sum + line.quantity, 0) !== cart.totalQuantity)
    throw new Error('We couldn’t load your complete cart. Please refresh it before subscribing.')
  if (product.id !== POUCH_PRODUCT_ID) throw new Error('Subscription options are unavailable. Please refresh your cart.')
  const mapped = targets.map(line => {
    const variant = product.variants.nodes.find(v => v.id === line.merchandise.id)
    const contents = variantContents(variant)
    const single = contents && product.variants.nodes.find(v => POUCH_SINGLE_VARIANTS.includes(v.id) && variantContents(v)?.flavor === contents.flavor)
    if (!variant?.availableForSale || !contents || !single?.availableForSale)
      throw new Error('Remove unavailable cans before switching to a subscription.')
    const quantity = line.quantity * contents.cans
    if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 2_147_483_647)
      throw new Error('Please review your can quantities before subscribing.')
    return { line, single, quantity }
  })
  const count = mapped.reduce((sum, item) => sum + item.quantity, 0)
  const existingCount = cart.lines.nodes.filter(line => POUCH_SINGLE_VARIANTS.includes(line.merchandise.id) && STANDARD_SUB_PLANS.includes(line.sellingPlanAllocation?.sellingPlan.id ?? '')).reduce((sum, line) => sum + line.quantity, 0)
  const pricingCount = count + existingCount
  if (pricingCount < 2) throw new Error('Subscriptions start at 2 cans. Add one more can to subscribe.')
  const sellingPlanId = STANDARD_SUB_PLANS[pricingCount >= 5 ? 1 : 0]
  let renewalCents = 0
  const renewalPerVariant: Record<string, number> = {}
  const currency = cart.cost.totalAmount.currencyCode
  const updates = mapped.map(({ line, single, quantity }) => {
    const allocation = single.sellingPlanAllocations?.nodes.find(a => a.sellingPlan.id === sellingPlanId)
    const price = allocation?.priceAdjustments.at(-1)?.price
    const cents = price && Math.round(Number(price.amount) * 100)
    if (!allocation?.sellingPlan.recurringDeliveries || !allocation.sellingPlan.options?.some(o => o.name === 'Order Frequency and Unit' && o.value === '1-month') || !cents || price?.currencyCode !== currency)
      throw new Error('We couldn’t confirm monthly subscription terms. Please refresh your cart.')
    renewalCents += cents * quantity
    renewalPerVariant[single.id] = cents
    return { id: line.id, merchandiseId: single.id, quantity, sellingPlanId }
  })
  const tier = blackFridayActive(now) ? subscriptionBlackFridayTier(pricingCount) : null
  return { count, renewalCents, currency, renewalPerVariant, updates, firstDeliveryCents: tier ? Math.round(tier.price * 100) * count : null }
}

/** Shopify can merge line IDs; compare merchandise, properties, mode and quantities instead. */
export function subscriptionUpgradeConfirmed(before: Cart, after: Cart, upgrade: SubscriptionUpgrade) {
  for (const line of after.lines.nodes) {
    const update = upgrade.updates.find(u => u.merchandiseId === line.merchandise.id)
    if (!update || !STANDARD_SUB_PLANS.includes(line.sellingPlanAllocation?.sellingPlan.id ?? '')) continue
    const renewal = line.sellingPlanAllocation?.priceAdjustments?.at(-1)?.price
    if (line.sellingPlanAllocation?.sellingPlan.id !== update.sellingPlanId || renewal?.currencyCode !== upgrade.currency || Math.round(Number(renewal?.amount) * 100) !== upgrade.renewalPerVariant[line.merchandise.id]) return false
  }
  const grouped = (lines: CartLineNode[], converted: boolean) => {
    const result = new Map<string, number>()
    for (const line of lines) {
      const change = converted ? upgrade.updates.find(u => u.id === line.id) : undefined
      const attributes = [...(line.attributes ?? [])].sort((a, b) => a.key.localeCompare(b.key) || a.value.localeCompare(b.value))
      const plan = change?.sellingPlanId ?? line.sellingPlanAllocation?.sellingPlan.id ?? null
      // The existing standard plans are normalized to the combined subscription quantity.
      const normalizedPlan = STANDARD_SUB_PLANS.includes(plan ?? '') ? 'standard-monthly' : plan
      const key = JSON.stringify([change?.merchandiseId ?? line.merchandise.id, normalizedPlan, attributes])
      result.set(key, (result.get(key) ?? 0) + (change?.quantity ?? line.quantity))
    }
    return JSON.stringify([...result].sort(([a], [b]) => a.localeCompare(b)))
  }
  return before.id === after.id && grouped(before.lines.nodes, true) === grouped(after.lines.nodes, false)
}
