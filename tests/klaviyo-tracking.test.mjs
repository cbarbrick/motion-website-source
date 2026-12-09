import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import { standardCheckoutUrl } from '../lib/checkout-url.ts'

const source = ts.transpileModule(readFileSync(new URL('../lib/klaviyo.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText
function setup({ consent = false, path = '/shop', sdk } = {}) {
  const listeners = new Set(), exports = {}
  const state = { consent, gpc: false }
  const window = { location: { pathname: path }, klaviyo: sdk,
    addEventListener: (_, fn) => listeners.add(fn), removeEventListener: (_, fn) => listeners.delete(fn) }
  runInNewContext(source, { exports, window, URL, process: { env: {} },
    require: name => name === './privacy' ? {
      CONSENT_EVENT: 'motion:privacy-change', hasConsent: () => state.consent && !state.gpc,
      privatePath: path => /^\/(account|support|partners|entries)/.test(path),
    } : { standardCheckoutUrl },
  })
  return { api: exports, window, state, change: () => [...listeners].forEach(fn => fn()) }
}
const product = { id: 'gid://shopify/Product/123', name: 'MOTION', price: 13.99, url: '/shop', image: '/can-v3.png' }
const money = amount => ({ amount: String(amount), currencyCode: 'USD' })
function line(id, quantity, total, plan = null) {
  return { id: `line-${id}`, quantity, cost: { subtotalAmount: money(total + 3), totalAmount: money(total) },
    merchandise: { id: `gid://shopify/ProductVariant/${id}`, title: id === '1' ? 'Mint' : 'Mango',
      image: { url: 'https://cdn.example.test/can.png' }, price: money(13.99),
      product: { id: 'gid://shopify/Product/123', title: 'MOTION Pouches', handle: 'motion-limitless-pouches' } },
    sellingPlanAllocation: plan ? { sellingPlan: { id: plan } } : null }
}
const cart = { id: 'test-cart', checkoutUrl: 'https://shop.motionpouches.com/cart/c/test?key=fixture',
  cost: { totalAmount: money(25.17) }, lines: { nodes: [line('1', 2, 16.78, 'monthly'), line('2', 1, 8.39, 'monthly')] } }

test('consent granted after mount records the current product once and uses catalog ID/absolute URLs', () => {
  const s = setup()
  const sent = new Set()
  const stop = s.api.observeKlaviyoProduct(product, sent)
  assert.equal(s.window._klOnsite, undefined)
  s.state.consent = true; s.change(); s.change()
  assert.equal(s.window._klOnsite.length, 1)
  const [method, event, data] = s.window._klOnsite[0]
  assert.equal(method, 'track'); assert.equal(event, 'Viewed Product')
  assert.equal(data.ProductID, '123')
  assert.equal(data.URL, 'https://www.motionpouches.com/shop')
  assert.equal(data.ImageURL, 'https://www.motionpouches.com/can-v3.png')
  stop()
  // Strict Mode's effect setup/cleanup cycle must not double the view.
  s.api.observeKlaviyoProduct(product, sent)()
  assert.equal(s.window._klOnsite.length, 1)
})

test('leaving a page before consent does not replay its product view', () => {
  const s = setup()
  s.api.observeKlaviyoProduct(product)()
  s.state.consent = true; s.change()
  assert.equal(s.window._klOnsite, undefined)
})

test('SDK startup queue retains identify and track in order, without retry expiry', () => {
  const s = setup({ consent: true })
  s.api.klIdentify({ email: 'tracking@example.test' })
  s.api.klViewedProduct(product)
  assert.deepEqual(Array.from(s.window._klOnsite, item => item[0]), ['identify', 'track'])
  assert.equal(s.window._klOnsite[1][1], 'Viewed Product')
})

test('no events or identity are queued without consent, under GPC, or on private pages', () => {
  for (const options of [{}, { consent: true, path: '/account' }, { consent: true, path: '/support' }]) {
    const s = setup(options)
    s.api.klViewedProduct(product); s.api.klIdentify({ email: 'tracking@example.test' })
    assert.equal(s.window._klOnsite, undefined)
  }
  const s = setup({ consent: true }); s.state.gpc = true
  assert.equal(s.api.klViewedProduct(product), false)
  assert.equal(s.window._klOnsite, undefined)
})

test('SDK errors never interrupt the cart and legacy push remains supported', async () => {
  const broken = setup({ consent: true, sdk: { track: () => { throw new Error('blocked') } } })
  assert.doesNotThrow(() => broken.api.klAddedCartItems(cart, [{ merchandiseId: 'gid://shopify/ProductVariant/1', quantity: 2, sellingPlanId: 'monthly' }]))
  const rejected = setup({ consent: true, sdk: { track: () => Promise.reject(new Error('blocked')) } })
  rejected.api.klViewedProduct(product)
  await Promise.resolve()
  const calls = []
  const legacy = setup({ consent: true, sdk: { push: args => calls.push(args) } })
  legacy.api.klViewedProduct(product)
  assert.equal(calls.length, 1)
})

test('one mixed-box action carries all items, actual discounts, product IDs and the recovery URL', () => {
  const s = setup({ consent: true })
  s.api.klAddedCartItems(cart, [
    { merchandiseId: 'gid://shopify/ProductVariant/1', quantity: 2, sellingPlanId: 'monthly' },
    { merchandiseId: 'gid://shopify/ProductVariant/2', quantity: 1, sellingPlanId: 'monthly' },
  ])
  assert.equal(s.window._klOnsite.length, 1)
  const [, event, props] = s.window._klOnsite[0]
  assert.equal(event, 'Added to Cart')
  assert.equal(props.$value, 25.17); assert.equal(props.Currency, 'USD')
  assert.equal(props.Items.length, 2); assert.equal(props.AddedItems.length, 2)
  assert.equal(props.AddedItemProductID, '123'); assert.equal(props.AddedItemVariantID, '1')
  assert.equal(props.Items[0].RowTotal, 16.78); assert.equal(props.Items[0].ItemPrice, 8.39)
  assert.equal(new URL(props.CheckoutURL).searchParams.get('key'), 'fixture')
  assert.equal(new URL(props.CheckoutURL).searchParams.get('skip_shop_pay'), 'true')
})

test('an unchanged add-on cart emits nothing; partial adds report only the confirmed increase', () => {
  const s = setup({ consent: true })
  const request = [{ merchandiseId: 'gid://shopify/ProductVariant/1', quantity: 2, sellingPlanId: 'monthly' }]
  s.api.klAddedCartItems(cart, request, cart)
  assert.equal(s.window._klOnsite, undefined)
  const before = { ...cart, lines: { nodes: [line('1', 1, 8.39, 'monthly'), line('2', 1, 8.39, 'monthly')] } }
  s.api.klAddedCartItems(cart, request, before)
  assert.equal(s.window._klOnsite[0][2].AddedItemQuantity, 1)
})

test('checkout event properties include every cart item and recovery URL', () => {
  const s = setup()
  const props = s.api.klCartProperties(cart)
  assert.equal(props.Items.length, 2)
  assert.equal(props.Items[1].ImageURL, 'https://cdn.example.test/can.png')
  assert.equal(props.Items[1].ProductURL, 'https://www.motionpouches.com/shop')
  assert.equal(props.$value, 25.17)
})
