import test from 'node:test'
import assert from 'node:assert/strict'
import { merchEntryEstimate } from '../lib/merch-entries.ts'
import { merchCartLine } from '../lib/merch-preorder-terms.ts'
const now = new Date('2026-10-27T17:00:00-04:00')
const usd = amount => ({ amount, currencyCode: 'USD' })

test('sticker and merch prices use whole dollars at the shared campaign rate', () => {
  for (const [amount, entries] of [['10.00', 500], ['8.00', 400], ['29.99', 1450], ['30.00', 1500], ['55.00', 2750]]) {
    assert.equal(merchEntryEstimate(usd(amount), undefined, now).totalEntries, entries)
  }
  assert.equal(merchEntryEstimate(usd('29.99'), usd('30.00'), now).from, true)
  assert.equal(merchEntryEstimate(usd('29.01'), usd('29.99'), now).from, false)
})

test('unsupported money, invalid prices and ended campaigns cannot advertise entries', () => {
  for (const amount of ['', 'NaN', 'Infinity', '-1', '0', '10oops']) assert.equal(merchEntryEstimate(usd(amount), undefined, now), null)
  assert.equal(merchEntryEstimate({ amount: '10', currencyCode: 'CAD' }, undefined, now), null)
  assert.equal(merchEntryEstimate(usd('10'), usd('8'), now), null)
  assert.equal(merchEntryEstimate(usd('10'), undefined, new Date('2026-11-14')), null)
})

test('regular stickers go to the cart without preorder order properties', () => {
  assert.deepEqual(merchCartLine('sticker-variant', false), { merchandiseId: 'sticker-variant', quantity: 1 })
  assert.equal(merchCartLine('preorder-variant', true).attributes.some(a => a.key === 'Order type' && a.value === 'Preorder'), true)
})
