import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

const source = ts.transpileModule(readFileSync(new URL('../lib/checkout-offer.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText

function setup(blockStorage = false) {
  const values = new Map(), exports = {}
  runInNewContext(source, { exports, sessionStorage: {
    getItem(key) { if (blockStorage) throw Error('Storage denied'); return values.get(key) ?? null },
    setItem(key, value) { if (blockStorage) throw Error('Storage denied'); values.set(key, value) },
  } })
  return { claim: exports.claimCheckoutOffer, values }
}

test('the offer is shown once for a cart across close, reload, and Shopify return', () => {
  const { claim, values } = setup(), seen = new Set()
  assert.equal(claim('cart-1?key=private', seen), true)
  assert.equal(claim('cart-1?key=private', seen), false)
  assert.equal(claim('cart-1?key=rotated', new Set()), false)
  assert.equal(claim('cart-2?key=private', new Set()), true)
  assert.equal([...values.keys()].some(key => key.includes('private')), false)
})

test('blocked storage cannot trap a customer in repeat offers', () => {
  const { claim } = setup(true), seen = new Set()
  assert.equal(claim('cart-1', seen), true)
  assert.equal(claim('cart-1', seen), false)
})

test('eligibility reminders are independent of the old upsell and each other', () => {
  const { claim, values } = setup(), seen = new Set()
  assert.equal(claim('cart-1?key=private', seen), true)
  assert.equal(claim('cart-1?key=private', seen, 'merch-only'), true)
  assert.equal(claim('cart-1?key=private', seen, 'merch-only'), false)
  assert.equal(claim('cart-1?key=rotated', new Set(), 'merch-only'), false)
  assert.equal(claim('cart-1?key=private', seen, 'one-time-pouches'), true)
  assert.equal([...values.keys()].some(key => key.includes('private')), false)
})
