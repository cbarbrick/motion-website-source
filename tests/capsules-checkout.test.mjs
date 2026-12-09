import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

function load(path, imports = {}) {
  const source = ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  const exports = {}
  runInNewContext(source, { exports, require: name => imports[name] })
  return exports
}
const pricing = load('../lib/capsules.ts')
const plan = { id: 'monthly', name: 'Monthly', priceAdjustments: [] }
const variant = { id: 'capsule-variant', availableForSale: true, price: { amount: '79', currencyCode: 'USD' }, sellingPlanAllocations: { nodes: [{ sellingPlan: plan, priceAdjustments: [{ price: { amount: '55.3', currencyCode: 'USD' } }] }] } }
const cart = { id: 'existing-cart', checkoutUrl: 'https://shop.example/checkout', totalQuantity: 4, discountCodes: [{ code: 'STEVE', applicable: true }] }
function setup(discountResult = { ...cart, discountCodes: [...cart.discountCodes, { code: 'LOCKIN40', applicable: true }] }) {
  const calls = []
  const api = load('../lib/capsules-cart.ts', {
    './capsules': pricing,
    './shopify': {
      createCart: async lines => { calls.push({ method: 'create', lines }); return cart },
      addToCart: async (id, lines) => { calls.push({ method: 'add', id, lines }); return cart },
      applyDiscountCodes: async (id, codes) => { calls.push({ method: 'discount', id, codes }); if (discountResult instanceof Error) throw discountResult; return discountResult },
    },
  })
  return { ...api, calls }
}

test('capsule offer and renewal use the live variant allocation; missing plans never get guessed prices', () => {
  const result = pricing.capsulePricing(variant, plan)
  assert.equal(result.regular, 79)
  assert.equal(result.subscription, 55.3)
  assert.equal(result.first, 33.18)
  assert.equal(result.renewal, 55.3)
  assert.equal(pricing.capsulePricing(variant, { ...plan, id: 'other' }).first, null)
  assert.equal(pricing.capsulePricing({ ...variant, sellingPlanAllocations: undefined }, plan).subscription, null)
})

test('capsule checkout preserves the existing bag, quantity, monthly plan, and discount codes', async () => {
  const api = setup()
  const result = await api.prepareCapsuleOrder('existing-cart', variant, 2, plan)
  assert.equal(result.offerApplied, true)
  assert.equal(api.calls[0].method, 'add')
  assert.equal(api.calls[0].id, 'existing-cart')
  assert.equal(api.calls[0].lines[0].quantity, 2)
  assert.equal(api.calls[0].lines[0].sellingPlanId, 'monthly')
  assert.deepEqual(Array.from(api.calls[1].codes), ['STEVE', 'LOCKIN40'])
})

test('one-time capsules create a cart without a selling plan or subscription discount', async () => {
  const api = setup()
  await api.prepareCapsuleOrder(null, variant, 3, null)
  assert.equal(api.calls.length, 1)
  assert.equal(api.calls[0].method, 'create')
  assert.equal(api.calls[0].lines[0].quantity, 3)
  assert.equal('sellingPlanId' in api.calls[0].lines[0], false)
})

test('a rejected or failed discount retains the new bag for review without adding duplicate bottles', async () => {
  for (const response of [new Error('unavailable'), null, { ...cart, discountCodes: [{ code: 'LOCKIN40', applicable: false }] }]) {
    const api = setup(response)
    const result = await api.prepareCapsuleOrder(null, variant, 1, plan)
    assert.equal(result.offerApplied, false)
    assert.equal(result.cart.id, cart.id)
    assert.equal(api.calls.filter(call => call.method === 'create').length, 1)
  }
})

test('a capsule offer that displaces an existing bag discount requires review', async () => {
  const api = setup({ ...cart, discountCodes: [{ code: 'STEVE', applicable: false }, { code: 'LOCKIN40', applicable: true }] })
  const result = await api.prepareCapsuleOrder('existing-cart', variant, 1, plan)
  assert.equal(result.offerApplied, false)
})

test('sold-out products, invalid quantities, and unavailable plans cannot start checkout', async () => {
  for (const [item, quantity, subscription] of [
    [{ ...variant, availableForSale: false }, 1, plan], [variant, 0, plan], [variant, 4, plan], [variant, 1.5, plan],
    [variant, 1, { ...plan, id: 'unavailable' }],
  ]) {
    const api = setup()
    await assert.rejects(api.prepareCapsuleOrder(null, item, quantity, subscription))
    assert.equal(api.calls.length, 0)
  }
})
