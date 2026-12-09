import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import * as referralCode from '../lib/referral-code.ts'
import * as shippingProtection from '../lib/shipping-protection.ts'

const source = ts.transpileModule(readFileSync(new URL('../lib/cart-session.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText
const cart = { id: 'test-cart', totalQuantity: 3 }
function setup(blocked = false) {
  const values = new Map(), events = [], exports = {}, context = { path: "/shop" }
  runInNewContext(source, {
    exports, Event, CustomEvent,
    require: name => { if (name === './shipping-protection') return shippingProtection; if (name === './referral-code') return { ...referralCode, isBrendanPage: () => referralCode.isBrendanPage(context.path) }; throw new Error(`Unexpected import ${name}`) },
    localStorage: {
      getItem: key => { if (blocked) throw new Error('Storage blocked'); return values.get(key) ?? null },
      setItem: (key, value) => { if (blocked) throw new Error('Storage blocked'); values.set(key, value) },
      removeItem: key => values.delete(key),
    },
    window: { dispatchEvent: event => events.push(event.type) },
  })
  return { api: exports, values, events, context }
}
test('persist cart ID and count together for the next checkout', () => {
  const result = setup()
  result.api.rememberCart(cart)
  assert.equal(result.api.readCartId(), cart.id)
  assert.equal(result.values.get('motion_cart_count'), '3')
  assert.deepEqual(result.events, ['motion:cart-updated'])
})
test('the shipping protection service does not inflate the shopping-bag item count', () => {
  const result = setup()
  result.api.rememberCart({ ...cart, totalQuantity: 4, lines: { nodes: [
    { quantity: 3, merchandise: { id: 'pouches', product: { handle: 'pouches' } } },
    { quantity: 1, merchandise: { id: shippingProtection.SHIPPING_PROTECTION.variantId, product: { handle: shippingProtection.SHIPPING_PROTECTION.handle } } },
  ] } })
  assert.equal(result.values.get('motion_cart_count'), '3')
})
test('blocked storage leaves direct checkout usable', () => {
  const result = setup(true)
  assert.equal(result.api.readCartId(), null)
  assert.doesNotThrow(() => result.api.rememberCart(cart))
  assert.deepEqual(result.events, ['motion:cart-updated'])
})

test('blocked storage keeps the current cart in memory and opens the drawer', () => {
  const result = setup(true)
  result.api.openCart(cart)
  assert.equal(result.api.readCartId(), cart.id)
  assert.deepEqual(result.events, ['motion:cart-updated', 'motion:cart-open'])
  result.api.forgetCart()
  assert.equal(result.api.readCartId(), null)
})

for (const blocked of [false, true]) test(`Brendan and main-shop carts stay separate with storage blocked=${blocked}`, () => {
  const { api, context } = setup(blocked)
  api.rememberCart({ id: 'shop-order', totalQuantity: 2, attributes: [] })
  context.path = '/brendan-allen'
  assert.equal(api.readCartId(), null)
  assert.equal(api.readCartCount(), 0)
  api.rememberCart({ id: 'brendan-order', totalQuantity: 3, attributes: referralCode.referralAttributes('ALLIN') })
  assert.equal(api.readCartId(), 'brendan-order')
  context.path = '/shop'
  assert.equal(api.readCartId(), 'shop-order')
  assert.equal(api.readCartCount(), 2)
  api.forgetCart()
  context.path = '/brendan-allen'
  assert.equal(api.readCartId(), 'brendan-order')
})

test('an in-flight Brendan add cannot overwrite or open the main-shop cart after navigation', () => {
  const { api, events } = setup()
  api.rememberCart({ id: 'shop-order', totalQuantity: 2, attributes: [] })
  api.openCart({ id: 'brendan-order', totalQuantity: 3, attributes: referralCode.referralAttributes('ALLIN') })
  assert.equal(api.readCartId(), 'shop-order')
  assert.ok(!events.includes('motion:cart-open'))
})
