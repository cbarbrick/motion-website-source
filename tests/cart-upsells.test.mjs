import test from 'node:test'
import assert from 'node:assert/strict'
import { selectedUpsells, upsellCartLines, confirmedUpsells } from '../lib/cart-upsells.ts'

const variant = (id, price, availableForSale = true) => ({ id, title: id, availableForSale, price: { amount: price, currencyCode: 'USD' }, selectedOptions: [] })
const products = [
  { id: 'hoodie', handle: 'preorder-washed-charcoal-zip-hoodie', variants: { nodes: [variant('small', '55.00'), variant('large', '55.00'), variant('sold-out', '55.00', false)] } },
  { id: 'camo', handle: 'preorder-forest-camo-trucker', variants: { nodes: [variant('camo-one-size', '30.00')] } },
  { id: 'sticker', handle: 'motion-is-for-lovers-sticker-pack', variants: { nodes: [variant('sticker-pack', '8.00')] } },
]
const cart = lines => ({ lines: { nodes: lines.map(([id, quantity, subscription = false]) => ({ merchandise: { id }, quantity, sellingPlanAllocation: subscription ? {} : null })) } })

test('batch quick-add uses the chosen hoodie size and preserves preorder terms without setting prices or plans', () => {
  const selections = selectedUpsells(products, { hoodie: 'large' })
  const lines = upsellCartLines(selections)
  assert.deepEqual(lines.map(line => [line.merchandiseId, line.quantity]), [['large', 1], ['camo-one-size', 1], ['sticker-pack', 1]])
  assert.ok(lines.slice(0, 2).every(line => line.attributes.some(attr => attr.key === 'Order type' && attr.value === 'Preorder')))
  assert.equal(lines[2].attributes, undefined)
  assert.ok(lines.every(line => !('sellingPlanId' in line) && !('price' in line)))
  assert.deepEqual(selections.map(item => item.variant.price.amount), ['55.00', '30.00', '8.00'])
})

test('unavailable selections are never swapped to another size or submitted for purchase', () => {
  assert.deepEqual(selectedUpsells(products, { hoodie: 'sold-out' }).map(item => item.product.id), ['camo', 'sticker'])
  assert.throws(() => upsellCartLines([{ product: products[0], variant: products[0].variants.nodes[2] }]), /no longer available/)
  assert.throws(() => upsellCartLines([{ product: products[0], variant: products[1].variants.nodes[0] }]), /no longer available/)
  const one = selectedUpsells(products.slice(1, 2), {})[0]
  assert.throws(() => upsellCartLines([one, one]), /Choose available/)
})

test('confirmation handles repeat additions and partial availability without claiming missing items were added', () => {
  const selections = selectedUpsells(products, { hoodie: 'large' })
  const before = cart([['large', 1], ['sticker-pack', 2]])
  const partial = cart([['large', 2], ['sticker-pack', 2], ['camo-one-size', 1]])
  assert.deepEqual(confirmedUpsells(before, partial, selections).map(item => item.product.id), ['hoodie', 'camo'])
  assert.equal(confirmedUpsells(before, cart([['large', 1], ['sticker-pack', 2], ['camo-one-size', 1, true]]), selections).length, 0)
  assert.equal(confirmedUpsells(before, cart([['large', 2], ['sticker-pack', 3], ['camo-one-size', 1]]), selections).length, 3)
})
