import test from 'node:test'
import assert from 'node:assert/strict'
import { blackFridayCartCodes, blackFridayPlanUpdates, subscriptionSalePerCan, STANDARD_SUB_PLANS, onceSalePerCan } from '../lib/black-friday-offer.ts'
import { onceePerCan } from '../lib/buybox-v2.ts'

const active = Date.parse('2026-11-17T17:00:00Z')
const mint = 'gid://shopify/ProductVariant/42894249656391'
const line = (quantity, id = mint, subscription = false) => ({ quantity, merchandise: { id }, sellingPlanAllocation: subscription ? { sellingPlan: { id: 'monthly' } } : null })
const cart = (lines, codes = []) => ({ lines: { nodes: lines }, discountCodes: codes.map(code => ({ code, applicable: true })) })

test('one-time estimates match verified Shopify percentage-discount cents, without extra rounding', () => {
  // Storefront cart results captured on November 17, 2026, with Mint/Mango mixes.
  for (const [count, expectedCents] of [[1, 975], [2, 1820], [3, 2730], [5, 4225], [10, 8120], [20, 15600]]) {
    assert.equal(Math.round(onceSalePerCan(count, onceePerCan(count), active) * count * 100), expectedCents)
  }
})

test('automatic campaign needs no coupon; unrelated codes survive', () => {
  for (const count of [1, 2, 5, 10, 20]) {
    const value = cart([line(count)], ['ONCEVOL5', 'BF2026-ONCE35-20', 'WELCOME'])
    assert.deepEqual(blackFridayCartCodes(value, undefined, active), ['WELCOME'])
  }
})

test('expiry restores the normal box discount while preserving unrelated codes and reference prices', () => {
  const expired = Date.parse('2026-12-01T05:00:00Z')
  assert.deepEqual(blackFridayCartCodes(cart([line(5)], ['BF2026-ONCE35-5', 'WELCOME']), undefined, expired), ['WELCOME', 'ONCEVOL5'])
  assert.equal(onceSalePerCan(5, 12.99, expired), 12.99)
})

test('first-subscription estimates preserve native cents at every advertised pack size', () => {
  for (const [count, cents] of [[2, 1400], [3, 2100], [5, 3250], [10, 6250], [20, 12000]]) {
    assert.equal(Math.round(subscriptionSalePerCan(count, 7.79, active) * count * 100), cents)
  }
})

test('mixed carts get separate quantity tiers and leave influencer subscriptions alone', () => {
  const sub = { ...line(5, mint, true), sellingPlanAllocation: { sellingPlan: { id: STANDARD_SUB_PLANS[1] } } }
  assert.deepEqual(blackFridayCartCodes(cart([line(3), sub, line(20, 'capsules')]), undefined, active), [])
  assert.deepEqual(blackFridayCartCodes(cart([line(5, mint, true)]), undefined, active), [])
})

test('quantity changes keep standard subscription pricing on the matching plan', () => {
  const sub = { ...line(3, mint, true), id: 'line-1', sellingPlanAllocation: { sellingPlan: { id: STANDARD_SUB_PLANS[1] } } }
  assert.deepEqual(blackFridayPlanUpdates(cart([sub]), active), [{ id: 'line-1', sellingPlanId: STANDARD_SUB_PLANS[0] }])
  assert.deepEqual(blackFridayPlanUpdates(cart([line(10, mint, true)]), active), [])
  assert.deepEqual(blackFridayPlanUpdates(cart([sub]), Date.parse('2026-12-01T05:00:00Z')), [])
})

test('prepacked pouches use automatic offers without coupon codes', () => {
  const pack = { ...line(1, 'gid://shopify/ProductVariant/42894342324295'), merchandise: { id: 'gid://shopify/ProductVariant/42894342324295', product: { id: 'gid://shopify/Product/7582527914055' } } }
  assert.deepEqual(blackFridayCartCodes(cart([pack]), undefined, active), [])
  assert.deepEqual(blackFridayCartCodes(cart([line(5), pack]), undefined, active), [])
})

test('expiry restores normal volume prices even after all old campaign codes were removed', () => {
  const expired = Date.parse('2026-12-01T05:00:00Z')
  assert.deepEqual(blackFridayCartCodes(cart([line(5)]), undefined, expired), ['ONCEVOL5'])
})
