import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import * as giveawayProducts from '../lib/giveaway-products.ts'
import * as retiredMerch from '../lib/retired-merch.ts'
import * as referralCode from '../lib/referral-code.ts'
import * as blackFridayOffer from '../lib/black-friday-offer.ts'
import * as cartSavings from '../lib/cart-savings.ts'
import { merchStatusLabel } from '../lib/merch-status.ts'

const source = ts.transpileModule(readFileSync(new URL('../lib/shopify.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText
const money = { amount: '10.00', currencyCode: 'USD' }
const cart = { id: 'cart', checkoutUrl: 'https://example.invalid/checkout', totalQuantity: 1, discountCodes: [], attributes: [],
  cost: { subtotalAmount: money, totalAmount: money }, lines: { nodes: [{ id: 'line', quantity: 1, attributes: [],
    merchandise: { id: 'limited', availableForSale: true, price: money, product: { handle: 'limited' } },
    cost: { subtotalAmount: money, totalAmount: money }, discountAllocations: [], sellingPlanAllocation: null,
  }] } }

function setup(availability, browser = false) {
  const api = {}, calls = [], events = []
  runInNewContext(source, { exports: api, AbortSignal, CustomEvent,
    process: { env: { NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN: 'shop.example' } },
    ...(browser ? { window: { dispatchEvent: event => events.push(event) } } : {}),
    require: name => {
      const imports = { './giveaway-products': giveawayProducts, './retired-merch': retiredMerch,
        './referral-code': { ...referralCode, getRefCode: () => null }, './black-friday-offer': blackFridayOffer,
        './cart-savings': cartSavings, './affiliate-customer-discount': { affiliateCustomerDiscount: async () => null } }
      if (!(name in imports)) throw new Error(`Unexpected import ${name}`)
      return imports[name]
    },
    fetch: async (url, options) => {
      const request = JSON.parse(options.body)
      calls.push({ ...request, cache: options.cache })
      if (request.query.includes('query VariantAvailability')) {
        const nodes = typeof availability === 'function' ? await availability(request.variables.ids)
          : request.variables.ids.map(id => ({ id, availableForSale: availability[id] }))
        return { ok: true, json: async () => ({ data: { nodes } }) }
      }
      return { ok: true, json: async () => ({ data: { cart, product: { variants: { nodes: [] } },
        ...Object.fromEntries(['cartCreate', 'cartLinesAdd', 'cartLinesUpdate', 'cartLinesRemove'].map(name => [name, { cart, userErrors: [] }])),
      } }) }
    },
  })
  return { api, calls, events }
}

const lines = [{ merchandiseId: 'limited', quantity: 1 }]
for (const [method, args] of [
  ['createCart', [lines]], ['addToCart', ['cart', lines]], ['addToExistingCart', ['cart', lines]],
  ['updateCartLine', ['cart', 'line', 2]],
  ['updateCartPurchaseModes', ['cart', [{ ...lines[0], id: 'line', sellingPlanId: 'plan' }]]],
  ['prepareCartCheckout', [cart]],
]) test(`sold-out limited stock blocks ${method} before any mutation`, async () => {
  const { api, calls } = setup({ limited: false })
  await assert.rejects(api[method](...args), error => error instanceof api.StockUnavailableError && error.variantIds[0] === 'limited')
  assert.ok(calls.every(call => !call.query.includes('mutation ')))
  assert.ok(calls.every(call => call.cache === 'no-store'))
})

test('zero-stock preorders and untracked inventory remain purchasable when Shopify permits sale', async () => {
  const { api, calls } = setup(ids => ids.map(id => ({ id, availableForSale: true,
    quantityAvailable: id === 'preorder' ? 0 : null, currentlyNotInStock: id === 'preorder' })))
  await api.createCart([{ merchandiseId: 'preorder', quantity: 2 }, { merchandiseId: 'untracked', quantity: 1 }])
  assert.equal(calls.filter(call => call.query.includes('mutation CartCreate')).length, 1)
  assert.deepEqual(calls[1].variables.lines, [{ merchandiseId: 'preorder', quantity: 2 }, { merchandiseId: 'untracked', quantity: 1 }])
})

test('one unavailable variant blocks a mixed selection without creating a partial cart', async () => {
  const { api, calls } = setup({ limited: false, preorder: true })
  await assert.rejects(api.createCart([...lines, { merchandiseId: 'preorder', quantity: 1 }]), /sold out/)
  assert.equal(calls.length, 1)
})

for (const unavailableRead of [async () => [null], async () => { throw new Error('Network unavailable') }]) {
  test('an incomplete or failed stock read does not invent a sold-out state or submit a purchase', async () => {
    const { api, calls, events } = setup(unavailableRead, true)
    await assert.rejects(api.createCart(lines), error => !(error instanceof api.StockUnavailableError))
    assert.equal(events.length, 0)
    assert.equal(calls.length, 1)
  })
}

test('sold-out items can still be removed from the cart', async () => {
  const { api, calls } = setup({ limited: false })
  await api.removeCartLine('cart', 'line')
  await api.updateCartLine('cart', 'line', 0)
  assert.equal(calls.some(call => call.query.includes('VariantAvailability')), false)
  assert.equal(calls.length, 2)
})

test('older availability responses cannot replace a newer displayed stock decision', async () => {
  const pending = []
  const { api, events } = setup(() => new Promise(resolve => pending.push(resolve)), true)
  const older = api.getVariantAvailability(['limited'])
  const newer = api.getVariantAvailability(['limited'])
  pending[1]([{ id: 'limited', availableForSale: false }]); await newer
  pending[0]([{ id: 'limited', availableForSale: true }]); await older
  assert.deepEqual(events.flatMap(event => Object.entries(event.detail)), [['limited', false]])
})

test('product stock reads bypass the server data cache', async () => {
  const { api, calls } = setup({})
  await api.getProduct('limited')
  assert.equal(calls[0].cache, 'no-store')
})

test('catalog sold-out status follows Shopify availability, including preorder-named handles', () => {
  assert.equal(merchStatusLabel('preorder-shirt', false), 'Sold out')
  assert.equal(merchStatusLabel('preorder-shirt', true), 'Preorder')
  assert.equal(merchStatusLabel('motion-mafia-box', false), 'Sold out')
  assert.equal(merchStatusLabel('motion-mafia-box', true), 'Limited stock')
  assert.notEqual(merchStatusLabel('preorder-shirt'), 'Sold out')
})
