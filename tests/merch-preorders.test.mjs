import test from 'node:test'
import assert from 'node:assert/strict'
import { AVAILABLE_MERCH_PREORDERS, MERCH_PREORDERS, isHiddenMerchPreorder } from '../lib/merch-preorders.ts'
import { preorderPricing, preorderVariants } from '../lib/merch-preorder-pricing.ts'
import { merchCartLine } from '../lib/merch-preorder-terms.ts'
import { relatedSwag } from '../lib/swag.ts'

test('all 37 approved designs are public, including both polos, with price holds excluded from stale recommendations', () => {
  const held = [
    'preorder-black-hooded-jacket',
  ]
  assert.equal(AVAILABLE_MERCH_PREORDERS.length, 37)
  assert.deepEqual(MERCH_PREORDERS.filter(p => isHiddenMerchPreorder(p.handle)).map(p => p.handle), held)
  assert.equal(isHiddenMerchPreorder('preorder-black-pink-camo-cap'), false)
  assert.equal(isHiddenMerchPreorder('lightweight-quarter-zip-pullover'), false)
  assert.equal(isHiddenMerchPreorder('all-over-print-unisex-athletic-long-shorts'), false)
  const recommendations = relatedSwag(MERCH_PREORDERS, 'current-shirt', 100)
  assert.equal(recommendations.length, 37)
  assert.ok(recommendations.every(p => !held.includes(p.handle)))
})

test('every unique design has a retail price and only the approved size range', () => {
  assert.equal(MERCH_PREORDERS.length, 38)
  assert.equal(new Set(MERCH_PREORDERS.map(product => product.handle)).size, 38)
  for (const product of MERCH_PREORDERS) {
    const variants = preorderVariants(product)
    assert.deepEqual(variants.map(variant => variant.size), product.category === 'Apparel' ? ['S', 'M', 'L', 'XL', '2XL'] : ['One size'])
    assert.ok(variants.every(variant => Number(variant.amount) > 0))
  }
})

test('preorder prices use the approved flat amounts and preserve other styles', () => {
  for (const [handle, base, twoXL] of [
    ['preorder-white-shield-tee', '30.00', '30.00'],
    ['preorder-black-blue-signature-hoodie', '45.00', '45.00'],
    ['preorder-washed-charcoal-zip-hoodie', '55.00', '55.00'],
    ['preorder-washed-blue-logo-joggers', '45.00', '45.00'],
    ['preorder-number-three-jersey', '35.00', '35.00'],
    ['preorder-blackout-long-sleeve', '40.00', '40.00'],
    ['preorder-black-blue-quarter-zip', '65.00', '65.00'],
    ['preorder-washed-charcoal-shorts', '50.00', '50.00'],
    ['preorder-contrast-collar-polo', '45.00', '45.00'],
    ['preorder-blackout-polo', '40.00', '40.00'],
    ['preorder-black-blue-tracksuit', '100.00', '100.00'],
    ['preorder-black-golf-pants', '50.00', '50.00'],
    ['preorder-blackout-always-forward-tee', '35.00', '35.00'],
  ]) {
    const product = MERCH_PREORDERS.find(product => product.handle === handle)
    assert.equal(preorderPricing(product).estimated, false)
    assert.deepEqual(preorderVariants(product).map(variant => variant.amount), [base, base, base, base, twoXL])
  }
  for (const [handle, amount] of [
    ['preorder-forest-camo-trucker', '30.00'],
    ['preorder-black-pink-camo-cap', '30.00'],
    ['preorder-washed-black-cap', '30.00'],
    ['preorder-black-knit-beanie', '20.00'],
    ['preorder-crossbody-pouch', '30.00'],
    ['preorder-heritage-duffel', '55.00'],
    ['preorder-travel-duffel', '55.00'],
  ]) {
    const product = MERCH_PREORDERS.find(product => product.handle === handle)
    assert.deepEqual(preorderVariants(product), [{ size: 'One size', amount }])
    assert.equal(preorderPricing(product).estimated, false)
  }
})

test('preorders carry shipping and full-payment terms without modifying normal merchandise', () => {
  const line = merchCartLine('gid://shopify/ProductVariant/123', true)
  assert.equal(line.merchandiseId, 'gid://shopify/ProductVariant/123')
  assert.equal(line.attributes.find(attribute => attribute.key === 'Order type').value, 'Preorder')
  assert.equal(line.attributes.find(attribute => attribute.key === 'Estimated shipping').value, 'About one month after your order')
  assert.equal(line.attributes.find(attribute => attribute.key === 'Payment').value, 'Paid in full at checkout')
  assert.deepEqual(merchCartLine('regular-item', false), { merchandiseId: 'regular-item', quantity: 1 })
})
