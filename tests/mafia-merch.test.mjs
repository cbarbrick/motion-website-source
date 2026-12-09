import test from 'node:test'
import assert from 'node:assert/strict'
import { mafiaMerchChoice, mafiaShirtSizes, resolveMafiaVariant, mafiaCartLine, mafiaCartSelection } from '../lib/mafia-merch.ts'

const shirt = size => ({
  id: `shirt-${size}`, title: `T-shirt / ${size}`, availableForSale: true,
  price: { amount: '250.00', currencyCode: 'USD' },
  compareAtPrice: { amount: '500.00', currencyCode: 'USD' },
  selectedOptions: [{ name: 'Merch choice', value: 'T-shirt' }, { name: 'Size', value: size }],
})
const hat = { ...shirt('One size'), id: 'hat', title: 'Hat / One size',
  selectedOptions: [{ name: 'Merch choice', value: 'Hat' }, { name: 'Size', value: 'One size' }] }
const variants = [...['S', 'M', 'L', 'XL', '2XL'].map(shirt), hat]

test('Mafia orders require a merch choice and a shirt size only for shirts', () => {
  assert.equal(resolveMafiaVariant(variants, null, 'L'), null)
  assert.equal(resolveMafiaVariant(variants, 'T-shirt', ''), null)
  assert.equal(resolveMafiaVariant(variants, 'T-shirt', 'L').id, 'shirt-L')
  assert.equal(resolveMafiaVariant(variants, 'T-shirt', '3XL'), null)
  assert.equal(resolveMafiaVariant(variants, 'Hat', '').id, 'hat')
  assert.deepEqual(mafiaShirtSizes(variants), ['S', 'M', 'L', 'XL', '2XL'])
})

test('switching from a selected shirt to a hat does not send a stale shirt size', () => {
  const line = mafiaCartLine(resolveMafiaVariant(variants, 'Hat', 'XL'))
  assert.deepEqual(line, { merchandiseId: 'hat', quantity: 1, attributes: [{ key: 'Merch choice', value: 'Hat' }] })
  const shirtLine = mafiaCartLine(resolveMafiaVariant(variants, 'T-shirt', 'XL'))
  assert.equal(shirtLine.merchandiseId, 'shirt-XL')
  assert.deepEqual(shirtLine.attributes, [{ key: 'Merch choice', value: 'T-shirt' }, { key: 'Shirt size', value: 'XL' }])
})

test('existing size-only inventory is never used as hat stock', () => {
  const legacy = variants.slice(0, 5).map(variant => ({ ...variant, selectedOptions: [{ name: 'Shirt size', value: variant.selectedOptions[1].value }] }))
  assert.equal(mafiaMerchChoice(legacy[0]), 'T-shirt')
  assert.equal(resolveMafiaVariant(legacy, 'T-shirt', 'M').id, 'shirt-M')
  assert.equal(resolveMafiaVariant(legacy, 'Hat', 'M'), null)
  assert.equal(mafiaMerchChoice({ ...hat, selectedOptions: [{ name: 'Title', value: 'Default Title' }] }), null)
})

test('unavailable merchandise remains unavailable without falling back to another size or choice', () => {
  const unavailable = variants.map(variant => ({ ...variant, availableForSale: variant.id !== 'hat' && variant.id !== 'shirt-L' }))
  assert.equal(resolveMafiaVariant(unavailable, 'Hat', 'M').availableForSale, false)
  assert.equal(resolveMafiaVariant(unavailable, 'T-shirt', 'L').availableForSale, false)
  assert.equal(resolveMafiaVariant(unavailable, 'T-shirt', 'M').availableForSale, true)
})

test('cart summaries show the fulfillment choice and keep other merchandise unchanged', () => {
  const line = { merchandise: { product: { handle: 'motion-mafia-box' } }, attributes: mafiaCartLine(shirt('2XL')).attributes }
  assert.equal(mafiaCartSelection(line), 'T-shirt · 2XL')
  assert.equal(mafiaCartSelection({ ...line, attributes: mafiaCartLine(hat).attributes }), 'Hat')
  assert.equal(mafiaCartSelection({ ...line, attributes: [] }), null)
  assert.equal(mafiaCartSelection({ ...line, merchandise: { product: { handle: 'another-shirt' } } }), null)
})
