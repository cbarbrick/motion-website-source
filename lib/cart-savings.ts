import type { Cart, CartLineNode, MoneyV2 } from './types'
import { POUCH_PRODUCT_ID, POUCH_SINGLE_VARIANTS } from './black-friday-offer'
import { onceePerCan } from './black-friday/buybox-v2'
import { cartLineCents } from './cart-entries'
import { isProtectionLine } from './shipping-protection'
import { merchRegularCents } from './merch-comparison'
import { MERCH_COLLECTION_HANDLE, STICKER_COLLECTION_HANDLE } from './giveaway-products'

export const CHECKOUT_SAVINGS_ATTRIBUTE = 'Full cart savings at review'
export const CHECKOUT_MERCH_OFFER_ATTRIBUTE = 'Merch discount'
export const CHECKOUT_OFFER_SAVINGS_ATTRIBUTE = 'Offer savings at review'
export const MERCH_OFFER_LABEL = '50% off merch applied'

const money = (value: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value / 100)

function cents(value: MoneyV2 | null | undefined): number | null {
  if (!value || value.currencyCode !== 'USD' || !value.amount.trim()) return null
  const amount = Number(value.amount)
  return Number.isFinite(amount) && amount >= 0 ? Math.round(amount * 100) : null
}

function isGiftCard(line: CartLineNode) {
  return line.merchandise.product.isGiftCard || line.merchandise.product.handle === 'gift-card'
}

function hasMerchSale(line: CartLineNode) {
  const price = cents(line.merchandise.price)
  const charged = cents(line.cost.totalAmount)
  return !isGiftCard(line) && !isProtectionLine(line) && Number.isSafeInteger(line.quantity) && line.quantity > 0 &&
    price !== null && price > 0 && charged !== null && charged <= price * line.quantity &&
    line.merchandise.product.collections?.nodes.some(collection =>
      [MERCH_COLLECTION_HANDLE, STICKER_COLLECTION_HANDLE].includes(collection.handle)) === true
}

function appliedOfferLabel(line: CartLineNode): string | null {
  if (POUCH_SINGLE_VARIANTS.includes(line.merchandise.id) || line.merchandise.product.id === POUCH_PRODUCT_ID) {
    for (const allocation of line.discountAllocations ?? []) {
      if ((cents(allocation.discountedAmount) ?? 0) <= 0) continue
      if (line.sellingPlanAllocation && /^50% off (?:your )?first\b/i.test(allocation.title ?? '')) return '50% off first subscription box applied'
      if (!line.sellingPlanAllocation && /^35% off one-time pouches\b/i.test(allocation.title ?? '')) return '35% off one-time pouches applied'
    }
  }
  return hasMerchSale(line) ? MERCH_OFFER_LABEL : null
}

/** Full savings for each confirmed offer, including reductions already built into its price. */
export function cartAppliedOffers(cart: Cart) {
  const savings = cartSavings(cart)
  if (!savings) return []
  const offers = new Map<string, number>()
  for (const line of cart.lines.nodes) {
    const label = appliedOfferLabel(line)
    const saved = savings.lines.find(item => item.id === line.id)?.savingsCents ?? 0
    if (label && saved > 0) offers.set(label, (offers.get(label) ?? 0) + saved)
  }
  return [...offers].map(([label, saved]) => `${label} · Saved ${money(saved)}`)
}

/** Full merchandise savings, including subscription and catalog sale pricing already built in. */
export function cartSavings(cart: Cart) {
  if (cart.promotionError || cart.cost.totalAmount.currencyCode !== 'USD') return null
  const items = cart.lines.nodes.filter(line => !isProtectionLine(line) && !isGiftCard(line))
  if (!items.length) return null
  const pouchCounts = [false, true].map(subscription => items.filter(line =>
    POUCH_SINGLE_VARIANTS.includes(line.merchandise.id) && Boolean(line.sellingPlanAllocation) === subscription)
    .reduce((sum, line) => sum + line.quantity, 0))
  const lines = []
  for (const line of items) {
    if (!Number.isSafeInteger(line.quantity) || line.quantity <= 0) return null
    const chargedCents = cents(line.cost.totalAmount)
    const catalogCents = cents(line.merchandise.price)
    if (chargedCents === null || catalogCents === null) return null
    let unitCents = catalogCents
    if (POUCH_SINGLE_VARIANTS.includes(line.merchandise.id)) {
      unitCents = Math.round(onceePerCan(pouchCounts[Number(Boolean(line.sellingPlanAllocation))]) * 100)
    } else if (line.merchandise.product.collections?.nodes.some(collection =>
      [MERCH_COLLECTION_HANDLE, STICKER_COLLECTION_HANDLE].includes(collection.handle))) {
      unitCents = merchRegularCents(line.merchandise.price) ?? catalogCents
    } else {
      unitCents = Math.max(catalogCents, cents(line.merchandise.compareAtPrice) ?? 0)
    }
    const regularCents = unitCents * line.quantity
    // A price above its known reference must not be presented as a saving.
    if (chargedCents > regularCents) return null
    lines.push({ id: line.id, regularCents, chargedCents, savingsCents: regularCents - chargedCents })
  }
  const regularCents = lines.reduce((sum, line) => sum + line.regularCents, 0)
  const chargedCents = lines.reduce((sum, line) => sum + line.chargedCents, 0)
  const savingsCents = regularCents - chargedCents
  return savingsCents > 0 ? { regularCents, chargedCents, savingsCents, lines } : null
}

/** A clearly dated-in-the-flow recap, not a claim that native checkout changes are observed. */
export function checkoutSavingsUpdates(cart: Cart, includeRecap = true) {
  const savings = includeRecap ? cartSavings(cart) : null
  const anchor = savings?.lines[0]?.id
  const value = savings ? `${money(savings.savingsCents)} (${money(savings.regularCents)} regular, ${money(savings.chargedCents)} in cart). Includes price reductions and discounts. Checkout changes may change savings.` : ''
  return cart.lines.nodes.flatMap(line => {
    const attributes = (line.attributes ?? []).filter(attribute => ![CHECKOUT_SAVINGS_ATTRIBUTE, CHECKOUT_MERCH_OFFER_ATTRIBUTE, CHECKOUT_OFFER_SAVINGS_ATTRIBUTE].includes(attribute.key))
    if (line.id === anchor) attributes.push({ key: CHECKOUT_SAVINGS_ATTRIBUTE, value })
    const label = savings ? appliedOfferLabel(line) : null
    const saved = savings?.lines.find(item => item.id === line.id)?.savingsCents ?? 0
    if (label && saved > 0) attributes.push({
      key: label === MERCH_OFFER_LABEL ? CHECKOUT_MERCH_OFFER_ATTRIBUTE : CHECKOUT_OFFER_SAVINGS_ATTRIBUTE,
      value: `${label}. Saved ${money(saved)}.`,
    })
    return JSON.stringify(attributes) === JSON.stringify(line.attributes ?? []) ? [] : [{ id: line.id, attributes }]
  })
}

/** Require another review if prices, quantities or renewal amounts change before handoff. */
export function cartPriceSignature(cart: Cart) {
  return JSON.stringify(cart.lines.nodes.map(line => [line.merchandise.id, line.quantity,
    line.sellingPlanAllocation?.sellingPlan.id ?? '', line.cost.totalAmount,
    line.sellingPlanAllocation?.priceAdjustments ?? []]).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))))
}

/** Compare pouch charges with the regular one-time price, including plan savings. */
export function cartPouchSavings(cart: Cart) {
  if (cart.promotionError || cart.cost.totalAmount.currencyCode !== 'USD') return null
  const pouches = cart.lines.nodes.filter(line =>
    POUCH_SINGLE_VARIANTS.includes(line.merchandise.id) ||
    line.merchandise.product.id === POUCH_PRODUCT_ID ||
    line.merchandise.product.handle === 'motion-limitless-pouches')
  // Prepacked variants have their own retail prices; don't label a partial total.
  if (!pouches.length || pouches.some(line => !POUCH_SINGLE_VARIANTS.includes(line.merchandise.id))) return null
  let regularCents = 0
  let chargedCents = 0
  // The storefront prices subscription and one-time boxes independently.
  for (const subscription of [false, true]) {
    const group = pouches.filter(line => Boolean(line.sellingPlanAllocation) === subscription)
    const count = group.reduce((sum, line) => sum + line.quantity, 0)
    if (group.some(line => !Number.isSafeInteger(line.quantity) || line.quantity <= 0 ||
      line.cost.subtotalAmount.currencyCode !== 'USD' ||
      !line.cost.totalAmount || line.cost.totalAmount.currencyCode !== 'USD' ||
      !Number.isFinite(Number(line.cost.totalAmount.amount)) || Number(line.cost.totalAmount.amount) < 0)) return null
    regularCents += Math.round(onceePerCan(count) * 100) * count
    chargedCents += group.reduce((sum, line) => sum + cartLineCents(line), 0)
  }
  const savingsCents = regularCents - chargedCents
  return savingsCents > 0 ? { regularCents, chargedCents, savingsCents } : null
}
