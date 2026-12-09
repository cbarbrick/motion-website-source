import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import * as pricing from '../lib/buybox-v2.ts'
import * as blackFriday from '../lib/black-friday-offer.ts'
import * as flavors from '../lib/shop-flavors.ts'

const code = ts.transpileModule(readFileSync(new URL('../lib/shop-extras.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText
function setup(api = {}) {
  const exports = {}
  runInNewContext(code, { exports, require(name) {
    if (name === './black-friday-offer') return blackFriday
    if (name === './buybox-v2') return pricing
    if (name === './shop-flavors') return flavors
    if (name === './shopify') return api
    throw new Error(`Unexpected dependency ${name}`)
  } })
  return exports
}
const planId = pricing.PLAN_A_ID
const variant = (flavor, changes = {}) => ({
  id: flavor, availableForSale: true, selectedOptions: [{ name: 'Flavor', value: `${flavor} - 1 Can` }],
  price: { amount: '14.99', currencyCode: 'USD' },
  sellingPlanAllocations: { nodes: [{ sellingPlan: { id: planId }, priceAdjustments: [
    { price: { amount: '8.39', currencyCode: 'USD' } }, { price: { amount: '9.99', currencyCode: 'USD' } },
  ] }] }, ...changes,
})
const cart = (id, lines) => ({ id, lines: { nodes: lines.map(([merchandiseId, quantity, plan]) => ({
  merchandise: { id: merchandiseId }, quantity,
  sellingPlanAllocation: plan ? { sellingPlan: { id: plan } } : null,
})) } })
const plain = value => JSON.parse(JSON.stringify(value))

test('quick pouch offers use live allocation prices and the existing plan without price overrides', () => {
  const input = flavors.SHOP_FLAVORS.map(flavor => variant(flavor.label))
  const original = structuredClone(input)
  const offers = setup().pouchExtras(input)
  assert.equal(offers.length, 3)
  for (const offer of offers) {
    assert.equal(offer.first.amount, (blackFriday.subscriptionSalePerCan(3, 8.39) * 3).toFixed(2))
    assert.equal(offer.renewal.amount, '29.97')
    assert.deepEqual(plain(offer.line), { merchandiseId: offer.flavor.label, quantity: 3, sellingPlanId: planId })
  }
  assert.deepEqual(input, original)
})

test('missing subscriptions, unavailable flavors, invalid money, and other pack sizes are not offered', () => {
  for (const bad of [
    { availableForSale: false }, { sellingPlanAllocations: { nodes: [] } },
    { selectedOptions: [{ value: 'Mint - 11 Cans' }] },
    { sellingPlanAllocations: { nodes: [{ sellingPlan: { id: planId }, priceAdjustments: [{ price: { amount: 'NaN', currencyCode: 'USD' } }] }] } },
  ]) assert.equal(setup().pouchExtras([variant('Mint', bad)]).length, 0)
})

test('quick additions keep the current cart and send exact merchandise, size, and subscription lines', async () => {
  const before = cart('saved', [['old-item', 1], ['Mint', 1, planId]])
  const after = cart('saved', [['old-item', 1], ['hoodie-xl', 1], ['Mint', 4, planId]])
  const requests = []
  const api = setup({ getCart: async id => { assert.equal(id, 'saved'); return before },
    addToExistingCart: async (id, lines) => { requests.push({ id, lines }); return after },
    createCart: async () => assert.fail('Existing cart must not be replaced'),
  })
  const lines = [{ merchandiseId: 'hoodie-xl', quantity: 1, attributes: [{ key: 'Order type', value: 'Preorder' }] },
    { merchandiseId: 'Mint', quantity: 3, sellingPlanId: planId }]
  const result = await api.addShopExtras('saved', lines)
  assert.equal(result.complete, true)
  assert.equal(result.cart, after)
  assert.deepEqual(requests, [{ id: 'saved', lines }])
})

test('only an explicitly missing cart can be recreated; network failures do not discard it', async () => {
  let created = 0
  const lines = [{ merchandiseId: 'stickers', quantity: 1 }]
  const createCart = async () => { created++; return cart('new', [['stickers', 1]]) }
  assert.equal((await setup({ getCart: async () => null, createCart }).addShopExtras('expired', lines)).complete, true)
  await assert.rejects(setup({ getCart: async () => { throw Error('offline') }, createCart }).addShopExtras('saved', lines), /offline/)
  assert.equal(created, 1)
})

test('partial fulfillment and one-time quantities cannot confirm a requested subscription addition', async () => {
  const lines = [{ merchandiseId: 'Mint', quantity: 3, sellingPlanId: planId }]
  const api = setup({ getCart: async () => cart('saved', []),
    addToExistingCart: async () => cart('saved', [['Mint', 3], ['Mint', 2, planId]]) })
  assert.equal((await api.addShopExtras('saved', lines)).complete, false)
})
