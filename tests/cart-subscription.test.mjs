import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import * as subscription from '../lib/cart-subscription.ts'
import { STANDARD_SUB_PLANS, POUCH_PRODUCT_ID, blackFridayCartCodes } from '../lib/black-friday-offer.ts'

const active = Date.parse('2026-11-20T12:00:00Z')
const mint = 'gid://shopify/ProductVariant/42894249656391', mango = 'gid://shopify/ProductVariant/42894249689159'
const blue = 'gid://shopify/ProductVariant/42894249623623', pack = 'gid://shopify/ProductVariant/42894342324295'
const price = amount => ({ amount, currencyCode: 'USD' })
const variant = (id, title, availableForSale = true) => ({ id, title, availableForSale, sellingPlanAllocations: { nodes: STANDARD_SUB_PLANS.map((id, i) => ({ sellingPlan: { id, recurringDeliveries: true, options: [{ name: 'Order Frequency and Unit', value: '1-month' }] }, priceAdjustments: [{ price: price(i ? '7.79' : '8.39') }, { price: price(i ? '8.99' : '9.99') }] })) } })
const product = { id: POUCH_PRODUCT_ID, variants: { nodes: [variant(mint, 'Mint - 1 Can'), variant(mango, 'Mango - 1 Can'), variant(pack, 'Mint - 5 Cans'), variant(blue, 'Blue Raspberry - 1 Can', false)] } }
const line = (id, merchandiseId, quantity, plan = null, attributes = []) => ({ id, quantity, attributes, merchandise: { id: merchandiseId, product: { id: [mint, mango, blue, pack].includes(merchandiseId) ? POUCH_PRODUCT_ID : 'other' } }, sellingPlanAllocation: plan ? { sellingPlan: { id: plan }, priceAdjustments: [{ price: price(plan === STANDARD_SUB_PLANS[1] ? '8.99' : '9.99') }] } : null })
const cart = lines => ({ id: 'same-cart', checkoutUrl: 'https://shop.example/checkout', discountCodes: [], cost: { totalAmount: price('1') }, lines: { nodes: lines } })

test('mixed cart upgrades all pouch flavors and preserves merchandise, capsule and protection lines', () => {
  const before = cart([line('mint', mint, 3), line('mango', mango, 2), line('shirt', 'shirt', 1), line('capsules', 'capsules', 2), line('protection', 'protection', 1)])
  const quote = subscription.subscriptionUpgrade(before, product, active)
  assert.equal(quote.count, 5)
  assert.equal(quote.renewalCents, 4495)
  assert.equal(quote.firstDeliveryCents, 3250)
  assert.deepEqual(quote.updates, [
    { id: 'mint', merchandiseId: mint, quantity: 3, sellingPlanId: STANDARD_SUB_PLANS[1] },
    { id: 'mango', merchandiseId: mango, quantity: 2, sellingPlanId: STANDARD_SUB_PLANS[1] },
  ])
  const after = structuredClone(before)
  after.lines.nodes.slice(0, 2).forEach(l => { l.sellingPlanAllocation = { sellingPlan: { id: STANDARD_SUB_PLANS[1] }, priceAdjustments: [{ price: price('8.99') }] } })
  assert.equal(subscription.subscriptionUpgradeConfirmed(before, after, quote), true)
  assert.deepEqual(blackFridayCartCodes(after, ['BF2026-ONCE35-5', 'MERCH50'], active), ['MERCH50'])
  after.lines.nodes[2].sellingPlanAllocation = { sellingPlan: { id: STANDARD_SUB_PLANS[1] } }
  assert.equal(subscription.subscriptionUpgradeConfirmed(before, after, quote), false)
})

test('prepacked boxes preserve actual can counts and line properties even when Shopify merges lines', () => {
  const attrs = [{ key: 'Source', value: 'campaign' }]
  const before = cart([line('box', pack, 2, null, attrs), line('single', mint, 1, null, attrs)])
  const quote = subscription.subscriptionUpgrade(before, product, active)
  assert.equal(quote.count, 11)
  assert.equal(quote.renewalCents, 9889)
  assert.equal(quote.firstDeliveryCents, 6875)
  assert.equal(quote.updates[0].quantity, 10)
  assert.equal(quote.updates[0].merchandiseId, mint)
  const after = cart([line('merged', mint, 11, STANDARD_SUB_PLANS[1], attrs)])
  assert.equal(subscription.subscriptionUpgradeConfirmed(before, after, quote), true)
  after.lines.nodes[0].quantity = 10
  assert.equal(subscription.subscriptionUpgradeConfirmed(before, after, quote), false)
})

test('existing subscriptions stay subscribed and count toward the monthly plan tier', () => {
  const before = cart([line('sub', mint, 3, STANDARD_SUB_PLANS[0]), line('once', mango, 2)])
  const quote = subscription.subscriptionUpgrade(before, product, active)
  assert.equal(quote.count, 2)
  assert.equal(quote.renewalCents, 1798)
  assert.equal(quote.updates.length, 1)
  assert.equal(quote.updates[0].sellingPlanId, STANDARD_SUB_PLANS[1])
  assert.equal(subscription.subscriptionUpgrade(cart([line('sub', mint, 5, STANDARD_SUB_PLANS[1])]), product, active), null)
})

test('single cans, unavailable flavors, unknown variants and unverified cadence cannot be converted', () => {
  assert.throws(() => subscription.subscriptionUpgrade(cart([line('one', mint, 1)]), product, active), /start at 2/)
  assert.throws(() => subscription.subscriptionUpgrade(cart([line('blue', blue, 5)]), product, active), /unavailable/)
  const unknown = line('unknown', mint, 5); unknown.merchandise.id = 'unknown'
  assert.throws(() => subscription.subscriptionUpgrade(cart([unknown]), product, active), /unavailable/)
  const changed = structuredClone(product)
  changed.variants.nodes[0].sellingPlanAllocations.nodes[1].sellingPlan.options[0].value = '2-month'
  assert.throws(() => subscription.subscriptionUpgrade(cart([line('mint', mint, 5)]), changed, active), /monthly subscription terms/)
})

test('outside the sale no first-box promotional estimate is promised', () => {
  const quote = subscription.subscriptionUpgrade(cart([line('mint', mint, 2)]), product, Date.parse('2026-12-02T12:00:00Z'))
  assert.equal(quote.firstDeliveryCents, null)
  assert.equal(quote.renewalCents, 1998)
})

test('a partial cart and a changed returned renewal cannot be accepted as a complete conversion', () => {
  const before = cart([line('mint', mint, 5)])
  assert.throws(() => subscription.subscriptionUpgrade({ ...before, totalQuantity: 6 }, product, active), /complete cart/)
  const quote = subscription.subscriptionUpgrade(before, product, active)
  const after = cart([line('mint', mint, 5, STANDARD_SUB_PLANS[1])])
  assert.equal(subscription.subscriptionUpgradeConfirmed(before, after, quote), true)
  after.lines.nodes[0].sellingPlanAllocation.priceAdjustments[0].price.amount = '10.99'
  assert.equal(subscription.subscriptionUpgradeConfirmed(before, after, quote), false)
})

function apiFixture(before, current, currentProduct, response) {
  const calls = [], exports = {}
  const source = ts.transpileModule(readFileSync(new URL('../lib/cart-subscription-api.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  runInNewContext(source, { exports, require: name => name === './cart-subscription' ? subscription : {
    getCart: async () => current, getProduct: async () => currentProduct,
    updateCartPurchaseModes: async (...args) => { calls.push(args); if (response instanceof Error) throw response; return response },
  } })
  return { calls, run: () => exports.subscribeCartPouches(before, subscription.subscriptionUpgrade(before, product)) }
}

test('changed cart or renewal terms block the mutation until the shopper reviews them', async () => {
  const before = cart([line('mint', mint, 5)])
  const changed = structuredClone(before); changed.lines.nodes[0].quantity = 6
  const stale = apiFixture(before, changed, product, before)
  await assert.rejects(stale.run(), /cart changed/)
  assert.equal(stale.calls.length, 0)
  const newPrice = structuredClone(product); newPrice.variants.nodes[0].sellingPlanAllocations.nodes[1].priceAdjustments[1].price.amount = '10.99'
  const repriced = apiFixture(before, before, newPrice, before)
  await assert.rejects(repriced.run(), /terms changed/)
  assert.equal(repriced.calls.length, 0)
})

test('uncertain mutations are never retried and partial conversions are never reported as successful', async () => {
  const before = cart([line('mint', mint, 3), line('mango', mango, 2)])
  const failed = apiFixture(before, before, product, new Error('Network failure'))
  await assert.rejects(failed.run(), /confirm your subscription change/)
  assert.equal(failed.calls.length, 1)
  const partial = structuredClone(before); partial.lines.nodes[0].sellingPlanAllocation = { sellingPlan: { id: STANDARD_SUB_PLANS[1] } }
  const uncertain = apiFixture(before, before, product, partial)
  await assert.rejects(uncertain.run(), /confirm all/)
  assert.equal(uncertain.calls.length, 1)
})


test('restocked Blue Raspberry can subscribe with Shopify availability and its existing plan', () => {
  const stocked = structuredClone(product)
  stocked.variants.nodes.find(v => v.id === blue).availableForSale = true
  const quote = subscription.subscriptionUpgrade(cart([line('blue', blue, 5)]), stocked, active)
  assert.equal(quote.firstDeliveryCents, 3250)
  assert.equal(quote.renewalCents, 4495)
  assert.equal(quote.updates[0].merchandiseId, blue)
  stocked.variants.nodes.find(v => v.id === blue).availableForSale = false
  assert.throws(() => subscription.subscriptionUpgrade(cart([line('blue', blue, 5)]), stocked, active), /unavailable/)
})
