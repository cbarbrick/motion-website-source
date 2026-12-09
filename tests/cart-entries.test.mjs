import test from 'node:test'
import assert from 'node:assert/strict'
import { cartEntryEstimate, cartLineCents } from '../lib/cart-entries.ts'
const date = new Date('2026-10-27T17:00:00-04:00')
const line = (handle, total, subscription = false, currency = 'USD') => ({
  quantity: 1, cost: { subtotalAmount: { amount: total, currencyCode: currency }, totalAmount: { amount: total, currencyCode: currency } }, discountAllocations: [],
  merchandise: { product: { handle } }, sellingPlanAllocation: subscription ? { sellingPlan: { id: 'plan' } } : null,
})
const cart = (...lines) => ({ lines: { nodes: lines }, cost: { totalAmount: { amount: '999.00', currencyCode: 'USD' } } })
test('same-cart subscription and merch combine cents before rounding once', () => {
  const result = cartEntryEstimate(cart(line('pouches', '25.17', true), line('hat', '29.99')), ['hat'], date)
  assert.equal(result.entries, 2750)
  assert.equal(result.eligibleSubtotal, 55.16)
  assert.equal(result.hasSubscription, true)
})
test('same-cart one-time pouches count while protection and gift cards stay excluded', () => {
  const result = cartEntryEstimate(cart(line('pouches', '25.17', true), line('pouches', '99'), line('motion-shipping-protection', '5'), line('gift-card', '100')), [], date)
  assert.equal(result.entries, 6200)
})
test('anonymous merch-only cart shows prior-subscriber entries conditionally', () => {
  const result = cartEntryEstimate(cart(line('hat', '30'), line('motion-limitless-capsules-150ct', '20')), ['hat'], date)
  assert.equal(result.entries, 0)
  assert.equal(result.subscriberEntries, 2500)
  assert.equal(result.hasSubscription, false)
})
test('discounted line amount is authoritative and is not discounted twice', () => {
  const discounted = { ...line('pouches', '25.17', true), discountAllocations: [{ discountedAmount: { amount: '6.00' } }] }
  discounted.cost.subtotalAmount.amount = '31.17'
  assert.equal(cartLineCents(discounted), 2517)
  assert.equal(cartEntryEstimate(cart(discounted), [], date).entries, 1250)
  delete discounted.cost.totalAmount
  assert.equal(cartLineCents(discounted), 2517)
})
test('removing subscription makes merch eligibility conditional; expired campaigns award no estimate', () => {
  assert.equal(cartEntryEstimate(cart(line('hat', '30')), ['hat'], date).entries, 0)
  assert.equal(cartEntryEstimate(cart(line('pouches', '25.17', true), line('hat', '30')), ['hat'], new Date('2026-11-13T05:01:00Z')).entries, 0)
})
test('invalid amounts and non-USD totals fail closed instead of promising entries', () => {
  assert.equal(cartEntryEstimate(cart(line('pouches', 'NaN', true)), [], date), null)
  assert.equal(cartEntryEstimate(cart(line('pouches', '25', true, 'CAD')), [], date), null)
})

test('original sticker entries require subscription eligibility and respect discounts', () => {
  const sticker = 'motion-sticker-pack'
  const alone = cartEntryEstimate(cart(line(sticker, '10')), [sticker], date)
  assert.equal(alone.entries, 0)
  assert.equal(alone.subscriberEntries, 500)
  const mixed = cartEntryEstimate(cart(line('pouches', '25.17', true), line(sticker, '8')), [sticker], date)
  assert.equal(mixed.entries, 1650)
})
