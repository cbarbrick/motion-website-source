import test from 'node:test'
import assert from 'node:assert/strict'
import { SHIPPING_PROTECTION as config, protectionVariant, protectionState, protectionCartLine, removalLineIds } from '../lib/shipping-protection.ts'
import { cartEntryEstimate } from '../lib/cart-entries.ts'
import { giveawayOrderSpend } from '../lib/giveaway-products.ts'

const money = amount => ({ amount, currencyCode: 'USD' })
const product = { id: config.productId, sellingPlanGroups: { nodes: [] }, variants: { nodes: [{
  id: config.variantId, availableForSale: true, requiresShipping: false, price: money('5.99'),
}] } }
const pouch = { id: 'pouches', quantity: 3, merchandise: { id: 'pouch-variant', requiresShipping: true,
  product: { handle: 'motion-limitless-pouches' } }, cost: { subtotalAmount: money('25.17'), totalAmount: money('25.17') },
  discountAllocations: [], sellingPlanAllocation: { sellingPlan: { id: 'monthly' } } }
const fee = { id: 'protection', quantity: 1, merchandise: { id: config.variantId, requiresShipping: false,
  product: { handle: config.handle } }, cost: { subtotalAmount: money('5.99'), totalAmount: money('5.99') },
  discountAllocations: [], sellingPlanAllocation: null }
const cart = (...lines) => ({ id: 'local-cart', cost: { totalAmount: money('31.16') }, lines: { nodes: lines } })

test('offer only the approved purchasable nonphysical variant at $5.99 USD', () => {
  assert.ok(protectionVariant(product))
  assert.equal(protectionVariant(null), null)
  for (const change of [{ availableForSale: false }, { requiresShipping: true }, { price: money('6.99') },
    { price: { amount: '5.99', currencyCode: 'CAD' } }, { id: 'different-variant' }]) {
    assert.equal(protectionVariant({ ...product, variants: { nodes: [{ ...product.variants.nodes[0], ...change }] } }), null)
  }
  assert.equal(protectionVariant({ ...product, sellingPlanGroups: { nodes: [{}] } }), null)
})

test('protection requires a shipment and cannot duplicate or become recurring', () => {
  assert.equal(protectionState(cart(pouch)).selected, false)
  assert.equal(protectionState(cart(pouch, fee)).valid, true)
  assert.equal(protectionState(cart(fee)).valid, false)
  assert.equal(protectionState(cart({ ...pouch, merchandise: { ...pouch.merchandise, requiresShipping: false } })).eligible, false)
  assert.equal(protectionState(cart(pouch, fee, { ...fee, id: 'duplicate' })).valid, false)
  assert.equal(protectionState(cart(pouch, { ...fee, quantity: 2 })).valid, false)
  assert.equal(protectionState(cart(pouch, { ...fee, sellingPlanAllocation: { sellingPlan: { id: 'monthly' } } })).valid, false)
  assert.equal(protectionState(cart(pouch, { ...fee, cost: { totalAmount: money('3.59') } })).valid, false)
  assert.equal(protectionCartLine().quantity, 1)
  assert.equal(protectionCartLine().sellingPlanId, undefined)
})

test('remove the fee with the final shipped item, preserving it for remaining shipments', () => {
  assert.deepEqual(removalLineIds(cart(pouch, fee), 'pouches'), ['pouches', 'protection'])
  assert.deepEqual(removalLineIds(cart(pouch, { ...pouch, id: 'second-item' }, fee), 'pouches'), ['pouches'])
  assert.deepEqual(removalLineIds(cart(pouch, fee), 'protection'), ['protection'])
})

test('protection adds no estimated or paid-order giveaway spend, even if miscategorized', () => {
  const now = new Date('2026-10-28T12:00:00Z')
  assert.deepEqual(cartEntryEstimate(cart(pouch, fee), [config.handle], now), cartEntryEstimate(cart(pouch), [], now))
  const result = giveawayOrderSpend([
    { product_id: 'pouches', quantity: 3, price: '8.39', selling_plan_id: 'monthly' },
    { product_id: config.productId, quantity: 1, price: '5.99', selling_plan_id: 'accidental-plan' },
  ], { capsuleProductId: 'capsules', merchProductIds: [config.productId] })
  assert.equal(result.subscriptionSubtotal, 25.17)
  assert.equal(result.subscriberProductSubtotal, 0)
})
