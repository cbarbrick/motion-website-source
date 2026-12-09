import test from 'node:test'
import assert from 'node:assert/strict'
import { giveawayOrderSpend, isSubscriptionLine } from '../lib/giveaway-products.ts'
const catalog = { capsuleProductId: 'gid://shopify/Product/2', merchProductIds: ['gid://shopify/Product/3'] }
const line = (product_id, extra = {}) => ({ product_id, quantity: 1, price: '25.17', ...extra })

test('subscription markers include current webhook selling_plan_id and exclude gift cards', () => {
  for (const marker of [{ selling_plan_id: 123 }, { selling_plan: {} }, { selling_plan_allocation: {} }]) {
    assert.equal(isSubscriptionLine(line(1, marker)), true)
    assert.equal(isSubscriptionLine(line(1, { ...marker, gift_card: true })), false)
  }
  assert.equal(isSubscriptionLine(line(1, { selling_plan_id: null })), false)
})

test('mixed-cart split excludes one-time pouches, gift cards and unrelated products', () => {
  assert.deepEqual(giveawayOrderSpend([
    line(1, { selling_plan_id: 123 }), line(2), line(3), line(1), line(99), line(3, { gift_card: true }),
  ], catalog), { isSubscription: true, subscriptionSubtotal: 25.17, subscriberProductSubtotal: 50.34 })
  assert.deepEqual(giveawayOrderSpend([line(2), line(3)], catalog), { isSubscription: false, subscriptionSubtotal: 0, subscriberProductSubtotal: 50.34 })
})

test('line quantities, allocated discounts and included taxes use shop currency and integer cents', () => {
  assert.deepEqual(giveawayOrderSpend([line(2, {
    quantity: 2, price: '80.00', price_set: { shop_money: { amount: '20.50' } },
    total_discount: '99.00', discount_allocations: [{ amount: '9.00', amount_set: { shop_money: { amount: '1.02' } } }, { amount: '0.18' }],
    tax_lines: [{ price: '3.00' }],
  })], catalog, true), { isSubscription: false, subscriptionSubtotal: 0, subscriberProductSubtotal: 36.80 })
  assert.equal(giveawayOrderSpend([line(3, { total_discount: '0.18' })], catalog).subscriberProductSubtotal, 24.99)
  assert.equal(giveawayOrderSpend([line(3, { tax_lines: [{ price: '2.00' }] })], catalog).subscriberProductSubtotal, 25.17)
})

test('malformed eligible spend fails for retry, fully discounted subscriptions still establish eligibility', () => {
  for (const lines of [[], [line(2, { price: undefined })], [line(3, { quantity: 0 })], [line(3, { discount_allocations: [{ amount: 'bad' }] })]]) {
    assert.throws(() => giveawayOrderSpend(lines, catalog))
  }
  assert.deepEqual(giveawayOrderSpend([line(1, { selling_plan_id: 123, total_discount: '25.17' })], catalog), { isSubscription: true, subscriptionSubtotal: 0, subscriberProductSubtotal: 0 })
})
