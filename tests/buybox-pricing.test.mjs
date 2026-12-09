import test from 'node:test'
import assert from 'node:assert/strict'
import { onceePerCan, onceVolumeCode, subPricingForPack, PLAN_A_ID, PLAN_B_ID } from '../lib/buybox-v2.ts'

test('one-time quantity tiers charge the approved per-can prices at both boundaries', () => {
  for (const [count, unit, total] of [
    [1, 14.99, 14.99], [3, 13.99, 41.97], [5, 12.99, 64.95],
    [9, 12.99, 116.91], [10, 12.49, 124.90], [19, 12.49, 237.31],
    [20, 11.99, 239.80], [21, 11.99, 251.79], [25, 11.99, 299.75],
  ]) {
    assert.equal(onceePerCan(count), unit, `${count} cans`)
    assert.equal(Math.round(count * onceePerCan(count) * 100), Math.round(total * 100))
  }
})

test('subscription first-box, renewal prices and plan IDs are unchanged at new one-time tiers', () => {
  assert.deepEqual(subPricingForPack(3), { planId: PLAN_A_ID, firstPerCan: 8.39, memberPerCan: 9.99 })
  for (const count of [5, 9, 10, 19, 20, 21, 25]) {
    assert.deepEqual(subPricingForPack(count), { planId: PLAN_B_ID, firstPerCan: 7.79, memberPerCan: 8.99 })
  }
})

test('larger one-time carts retain the smaller volume code for quantity reductions', () => {
  assert.equal(onceVolumeCode(1), null)
  assert.equal(onceVolumeCode(3), 'ONCEVOL')
  for (const count of [5, 10, 20, 21]) assert.equal(onceVolumeCode(count), 'ONCEVOL5')
})
