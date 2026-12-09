import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

const source = ts.transpileModule(readFileSync(new URL('../lib/commerce-events.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText
const item = { item_id: 'mint', item_name: 'MOTION', price: 8.39, quantity: 2 }
function setup({ consent = true, path = '/shop', blocked = false } = {}) {
  const calls = [], exports = {}
  runInNewContext(source, { exports,
    require: () => ({ hasConsent: category => consent && category === 'analytics', privatePath: p => p.startsWith('/account') }),
    window: { location: { pathname: path }, gtag: (...args) => { if (blocked) throw new Error('Blocked'); calls.push(args) } },
  })
  return { api: exports, calls }
}
test('cart events preserve multiple products and quantities, with currency', () => {
  const { api, calls } = setup()
  api.trackCommerce('add_to_cart', { value: 25.17, currency: 'USD', items: [item, { ...item, item_id: 'mango', quantity: 1 }] })
  assert.equal(calls[0][1], 'add_to_cart')
  assert.equal(calls[0][2].items.length, 2)
  assert.equal(calls[0][2].items[0].quantity, 2)
  assert.equal(calls[0][2].currency, 'USD')
})
test('no ecommerce tracking without consent or on private account pages', () => {
  for (const options of [{ consent: false }, { path: '/account' }]) {
    const { api, calls } = setup(options)
    api.trackCommerce('add_to_cart', { currency: 'USD', value: 16.78, items: [item] })
    assert.equal(calls.length, 0)
  }
})
test('analytics outages do not interrupt the buying action', () => {
  const { api } = setup({ blocked: true })
  assert.doesNotThrow(() => api.trackCommerce('add_to_cart', { currency: 'USD', value: 16.78, items: [item] }))
})
test('checkout records the actual cart mix, never a completed purchase', () => {
  const { api, calls } = setup()
  api.trackCheckout({ cost: { totalAmount: { amount: '25.17', currencyCode: 'USD' } }, lines: { nodes: [
    { quantity: 2, cost: { subtotalAmount: { amount: '16.78' } }, merchandise: { id: 'mint', title: 'Mint', product: { title: 'MOTION' } } },
    { quantity: 1, cost: { subtotalAmount: { amount: '8.39' } }, merchandise: { id: 'mango', title: 'Mango', product: { title: 'MOTION' } } },
  ] } })
  assert.equal(calls[0][1], 'begin_checkout')
  assert.equal(calls[0][2].value, 25.17)
  assert.equal(calls[0][2].items[0].price, 8.39)
  assert.equal(calls[0][2].items[1].item_id, 'mango')
  assert.equal(calls.some(call => call[1] === 'purchase'), false)
})
