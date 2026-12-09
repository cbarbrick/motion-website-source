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
import { selectedUpsells, upsellCartLines } from '../lib/cart-upsells.ts'

const source = ts.transpileModule(readFileSync(new URL('../lib/shopify.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText
const cart = { id: 'cart-existing', checkoutUrl: 'https://shop.example/checkout', totalQuantity: 3, discountCodes: [], lines: { nodes: [] } }
function setup(payload, env = { NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN: 'shop.example', NEXT_PUBLIC_SHOPIFY_STOREFRONT_ACCESS_TOKEN: 'public-test-token' }, referral = null, affiliateCoupon = null) {
  const calls = []
  const exports = {}
  runInNewContext(source, { exports, AbortSignal, process: { env }, require: name => {
    if (name === './giveaway-products') return giveawayProducts
    if (name === './retired-merch') return retiredMerch
    if (name === './referral-code') return { ...referralCode, getRefCode: () => referral }
    if (name === './black-friday-offer') return blackFridayOffer
    if (name === './cart-savings') return cartSavings
    if (name === './affiliate-customer-discount') return { affiliateCustomerDiscount: async () => affiliateCoupon }
    throw new Error(`Unexpected import ${name}`)
  }, fetch: async (url, options) => {
    const request = JSON.parse(options.body)
    // Stock preflights are tested separately in inventory-availability.test.mjs.
    // Keep these tests focused on the original cart/offer mutation sequence.
    if (request.query.includes('query VariantAvailability')) return { ok: true, json: async () => ({ data: { nodes: request.variables.ids.map(id => ({ id, availableForSale: true })) } }) }
    calls.push({ url, ...request, headers: options.headers, cache: options.cache, signal: options.signal, keepalive: options.keepalive })
    return { ok: true, json: async () => typeof payload === 'function' ? payload(request) : payload }
  } })
  return { api: exports, calls }
}

const savingsCart = { ...cart, cost: { totalAmount: { amount: '62.50', currencyCode: 'USD' } }, lines: { nodes: [{
  id: 'mint', quantity: 10, attributes: [{ key: 'Order type', value: 'Preserve me' }],
  merchandise: { id: blackFridayOffer.POUCH_SINGLE_VARIANTS[0], price: { amount: '14.99', currencyCode: 'USD' }, product: { handle: 'motion-limitless-pouches' } },
  cost: { subtotalAmount: { amount: '77.90', currencyCode: 'USD' }, totalAmount: { amount: '62.50', currencyCode: 'USD' } },
  sellingPlanAllocation: { sellingPlan: { id: 'gid://shopify/SellingPlan/3231350855' } }, discountAllocations: [],
}] } }
test('checkout writes the complete savings recap without changing quantities, plans or prices', async () => {
  const { api, calls } = setup(request => ({ data: { cartLinesUpdate: { cart: { ...savingsCart, lines: { nodes: [{
    ...savingsCart.lines.nodes[0], attributes: request.variables.lines[0].attributes,
  }] } }, userErrors: [] } } }))
  const result = await api.prepareCartCheckout(savingsCart)
  assert.equal(result.cost.totalAmount.amount, '62.50')
  assert.match(result.lines.nodes[0].attributes[1].value, /^\$62\.40 /)
  assert.deepEqual(Object.keys(calls[0].variables.lines[0]).sort(), ['attributes', 'id'])
  assert.equal(result.lines.nodes[0].attributes[0].value, 'Preserve me')
})
test('a checkout recap cannot succeed if Shopify reprices the cart or fails to save it', async () => {
  const missing = setup({ data: { cartLinesUpdate: { cart: savingsCart, userErrors: [] } } })
  await assert.rejects(() => missing.api.prepareCartCheckout(savingsCart), /prices changed/)
  const changed = setup(request => ({ data: { cartLinesUpdate: { cart: { ...savingsCart, lines: { nodes: [{
    ...savingsCart.lines.nodes[0], attributes: request.variables.lines[0].attributes,
    cost: { ...savingsCart.lines.nodes[0].cost, totalAmount: { amount: '77.90', currencyCode: 'USD' } },
  }] } }, userErrors: [] } } }))
  await assert.rejects(() => changed.api.prepareCartCheckout(savingsCart), /prices changed/)
})

test('mixed carts preserve preorder shipping properties on the Shopify handoff', async () => {
  const lines = [
    { merchandiseId: 'regular-merch', quantity: 1 },
    { merchandiseId: 'new-preorder', quantity: 1, attributes: [
      { key: 'Order type', value: 'Preorder' },
      { key: 'Estimated shipping', value: 'About one month after your order' },
      { key: 'Payment', value: 'Paid in full at checkout' },
    ] },
  ]
  const { api, calls } = setup({ data: { cartCreate: { cart, userErrors: [] }, cartLinesAdd: { cart, userErrors: [] } } })
  await api.createCart(lines)
  await api.addToCart('cart-existing', lines)
  assert.deepEqual(calls[0].variables.lines, lines)
  assert.deepEqual(calls[1].variables.lines, lines)
  assert.match(calls[0].query, /attributes\s*\{\s*key\s+value\s*\}/)
})

test('legacy customer coupon preserves existing and Black Friday savings for Shopify to choose the best offer', async () => {
  const coupon = 'MOTION5-' + 'A'.repeat(24)
  const existing = { ...cart, discountCodes: [{ code: 'EXISTING', applicable: true }], lines: { nodes: [{ id: 'mint-line', quantity: 5, merchandise: { id: 'gid://shopify/ProductVariant/42894249656391' }, sellingPlanAllocation: null }] } }
  const { api, calls } = setup(request => request.query.includes('CartDiscountCodesUpdate')
    ? { data: { cartDiscountCodesUpdate: { cart: { ...existing, discountCodes: request.variables.discountCodes.map(code => ({ code, applicable: false })) }, userErrors: [] } } }
    : { data: { cart: existing } }, undefined, null, coupon)
  const result = await api.getCart(existing.id)
  assert.equal(result.id, existing.id)
  const codes = calls.find(call => call.query.includes('CartDiscountCodesUpdate')).variables.discountCodes
  assert.ok(codes.includes('EXISTING')); assert.ok(codes.includes(coupon))
  assert.equal(codes.some(code => /^BF2026-/.test(code)), false)
})

test('quick subscription keeps selling plans, quantities, and existing cart on the Shopify handoff', async () => {
  const lines = [
    { merchandiseId: 'mint', quantity: 2, sellingPlanId: 'monthly-plan' },
    { merchandiseId: 'mango', quantity: 1, sellingPlanId: 'monthly-plan' },
  ]
  const { api, calls } = setup({ data: { cartCreate: { cart, userErrors: [] }, cartLinesAdd: { cart, userErrors: [] } } })
  assert.equal((await api.createCart(lines)).checkoutUrl, cart.checkoutUrl)
  assert.deepEqual(calls[0].variables, { lines })
  assert.equal((await api.addToCart('cart-existing', lines)).id, 'cart-existing')
  assert.deepEqual(calls[1].variables, { cartId: 'cart-existing', lines })
  assert.match(calls[1].query, /cartLinesAdd/)
  assert.equal(calls[0].cache, 'no-store')
  assert.equal(calls[1].cache, 'no-store')
})

test('a confirmed expired cart recovers in one click with the same selected items and plan', async () => {
  const lines = [{ merchandiseId: 'mango', quantity: 2, sellingPlanId: 'monthly-plan' }]
  const { api, calls } = setup(request => {
    if (request.query.includes('mutation CartLinesAdd')) return { data: { cartLinesAdd: { cart: null, userErrors: [{ field: ['cartId'], message: 'Cart does not exist' }] } } }
    if (request.query.includes('query Cart(')) return { data: { cart: null } }
    return { data: { cartCreate: { cart: { ...cart, id: 'fresh-cart' }, userErrors: [] } } }
  })
  assert.equal((await api.addToCart('expired-cart', lines)).id, 'fresh-cart')
  assert.equal(calls.length, 3)
  assert.deepEqual(calls[2].variables.lines, lines)
})

test('a protection add never recreates an expired cart with only the service fee', async () => {
  const { api, calls } = setup({ data: { cartLinesAdd: { cart: null, userErrors: [{ field: ['cartId'], message: 'Cart expired' }] } } })
  await assert.rejects(api.addToExistingCart('expired-cart', [{ merchandiseId: 'protection', quantity: 1 }]), /Cart expired/)
  assert.equal(calls.length, 1)
  assert.ok(calls.every(call => !call.query.includes('mutation CartCreate')))
})

test('quick-add sends selected merch together in one request to the original cart', async () => {
  const products = [
    { id: 'hoodie', handle: 'preorder-washed-charcoal-zip-hoodie', variants: { nodes: [{ id: 'hoodie-xl', availableForSale: true }] } },
    { id: 'stickers', handle: 'motion-is-for-lovers-sticker-pack', variants: { nodes: [{ id: 'stickers', availableForSale: true }] } },
  ]
  const lines = upsellCartLines(selectedUpsells(products, { hoodie: 'hoodie-xl' }))
  const { api, calls } = setup({ data: { cartLinesAdd: { cart, userErrors: [] } } })
  await api.addToExistingCart(cart.id, lines)
  assert.equal(calls.length, 1)
  assert.deepEqual(calls[0].variables, { cartId: cart.id, lines })
  assert.match(calls[0].query, /cartLinesAdd/)
  assert.doesNotMatch(calls[0].query, /cartCreate/)
})

test('the last physical item and its protection fee are removed in one request', async () => {
  const { api, calls } = setup({ data: { cartLinesRemove: { cart, userErrors: [] } } })
  await api.removeCartLines(cart.id, ['last-shipped-item', 'protection'])
  assert.equal(calls.length, 1)
  assert.deepEqual(calls[0].variables.lineIds, ['last-shipped-item', 'protection'])
})

test('an existing cart or an uncertain lookup is never replaced after a rejected add', async () => {
  for (const lookup of [{ data: { cart } }, { errors: [{ message: 'Temporary outage' }] }]) {
    const { api, calls } = setup(request => request.query.includes('mutation CartLinesAdd')
      ? { data: { cartLinesAdd: { cart: null, userErrors: [{ field: ['cartId'], message: 'Cart not available' }] } } }
      : lookup)
    await assert.rejects(api.addToCart('cart-existing', [{ merchandiseId: 'mint', quantity: 1 }]))
    assert.equal(calls.length, 2)
    assert.ok(calls.every(call => !call.query.includes('mutation CartCreate')))
  }
})

test('temporary cart fetch failures remain errors; only an explicit null means expired', async () => {
  await assert.rejects(setup({ errors: [{ message: 'Temporary outage' }] }).api.getCart('cart-existing'), /Temporary outage/)
  assert.equal(await setup({ data: { cart: null } }).api.getCart('expired-cart'), null)
})

test('quantity, removal and offer failures cannot silently report a successful cart change', async () => {
  for (const [operation, method, args] of [
    ['cartLinesUpdate', 'updateCartLine', ['cart-existing', 'line', 2]],
    ['cartLinesRemove', 'removeCartLine', ['cart-existing', 'line']],
    ['cartDiscountCodesUpdate', 'applyDiscountCodes', ['cart-existing', ['OFFER']]],
  ]) {
    const { api } = setup({ data: { cart: { ...cart, lines: { nodes: [{ id: 'line', merchandise: { id: 'mint' } }] } }, [operation]: { cart, userErrors: [{ message: 'Change unavailable' }] } } })
    await assert.rejects(api[method](...args), /Change unavailable/)
  }
})

test('requests have a time limit and affiliate attribution can survive checkout navigation', async () => {
  const { api, calls } = setup({ data: { cartAttributesUpdate: { cart: { ...cart, attributes: [{ key: 'motion_ref', value: 'TEST' }] }, userErrors: [] } } })
  await api.updateCartAttributes(cart.id, [{ key: 'motion_ref', value: 'TEST' }])
  assert.ok(calls[0].signal instanceof AbortSignal)
  assert.equal(calls[0].keepalive, true)
})

test('ALLIN is included atomically when a subscription cart is created, without a discount', async () => {
  const lines = [{ merchandiseId: 'mint', quantity: 3, sellingPlanId: 'monthly-plan' }]
  const { api, calls } = setup(request => ({ data: { cartCreate: { cart: { ...cart, attributes: request.variables.attributes }, userErrors: [] } } }), undefined, 'ALLIN')
  const result = await api.createCart(lines)
  assert.equal(result.attributes.find(attribute => attribute.key === 'motion_ref').value, 'ALLIN')
  assert.equal(calls.length, 1)
  assert.deepEqual(calls[0].variables.lines, lines)
  assert.equal(calls[0].variables.discountCodes, undefined)
  assert.match(calls[0].query, /cartCreate\(input: \{ lines: \$lines, attributes: \$attributes \}\)/)
})

test('missing attribution confirmation prevents an existing cart from receiving duplicate items on retry', async () => {
  const { api, calls } = setup(request => request.query.includes('query Cart(')
    ? { data: { cart: { ...cart, attributes: [] } } }
    : { data: { cartAttributesUpdate: { cart: { ...cart, attributes: [] }, userErrors: [] } } }, undefined, 'ALLIN')
  await assert.rejects(api.addToCart(cart.id, [{ merchandiseId: 'mint', quantity: 3 }]), /referral could not be confirmed/)
  assert.equal(calls.some(call => call.query.includes('mutation CartLinesAdd')), false)
})

test('other affiliate codes preserve unrelated cart attributes and are verified on the server', async () => {
  const saved = { ...cart, attributes: [{ key: 'gift_message', value: 'Keep this' }, { key: 'motion_ref', value: 'OLD' }] }
  const { api, calls } = setup(request => request.query.includes('query Cart(') ? { data: { cart: saved } }
    : { data: { cartAttributesUpdate: { cart: { ...saved, attributes: request.variables.attributes }, userErrors: [] } } })
  const result = await api.ensureCartReferral(cart.id, 'CREATOR')
  assert.equal(result.attributes.find(attribute => attribute.key === 'gift_message').value, 'Keep this')
  assert.equal(result.attributes.filter(attribute => attribute.key === 'motion_ref').length, 1)
  assert.equal(result.attributes.find(attribute => attribute.key === 'motion_ref').value, 'CREATOR')
  assert.equal(calls.length, 2)
})

test('confirmed ALLIN carts avoid duplicate updates and expired carts are never treated as confirmed', async () => {
  const { api, calls } = setup({ data: { cart: { ...cart, attributes: referralCode.referralAttributes('ALLIN') } } }, undefined, 'ALLIN')
  assert.equal((await api.ensureCartReferral(cart.id)).id, cart.id)
  assert.equal(calls.length, 1)
  assert.equal(await setup({ data: { cart: null } }, undefined, 'ALLIN').api.ensureCartReferral(cart.id), null)
})

test('an unavailable flavor or rejected selling plan never looks like successful checkout', async () => {
  for (const operation of ['cartCreate', 'cartLinesAdd']) {
    for (const result of [
      { cart, userErrors: [{ message: 'Selling plan unavailable' }] },
      { cart: null, userErrors: [] },
      { cart: { id: 'incomplete' }, userErrors: [] },
    ]) {
      const { api } = setup({ data: { [operation]: result } })
      await assert.rejects(operation === 'cartCreate' ? api.createCart([]) : api.addToCart('cart-existing', []))
    }
  }
})

test('Shopify service errors propagate and disconnected previews do not request a fake store', async () => {
  const { api } = setup({ errors: [{ message: 'Service unavailable' }] })
  await assert.rejects(api.createCart([]), /Service unavailable/)
  const disconnected = setup({}, {})
  assert.equal(await disconnected.api.getProduct('motion-limitless-pouches'), null)
  assert.equal(disconnected.calls.length, 0)
  await assert.rejects(disconnected.api.createCart([]), /not connected/)
  assert.equal(disconnected.calls.length, 0)
})

test('a domain-only connection loads public products, merch, and subscription carts without sending an empty token', async () => {
  const product = { id: 'product', title: 'MOTION' }
  const { api, calls } = setup({ data: { product, collection: { products: { nodes: [product] } }, cartCreate: { cart, userErrors: [] } } }, { NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN: 'shop.example' })
  assert.equal((await api.getProduct('motion-limitless-pouches')).id, 'product')
  assert.equal((await api.getCollectionProducts('merch')).length, 1)
  assert.equal((await api.createCart([{ merchandiseId: 'mint', quantity: 3, sellingPlanId: 'monthly-plan' }])).id, cart.id)
  assert.doesNotMatch(calls[1].query, /\btags\b/)
  for (const call of calls) {
    assert.equal(call.headers['X-Shopify-Storefront-Access-Token'], undefined)
    assert.match(call.url, /\/api\/2026-10\/graphql\.json$/)
  }
})

test('giveaway catalog paginates both collections, deduplicates stickers and excludes gift cards', async () => {
  const { api, calls } = setup(request => ({ data: {
    product: { id: 'capsules' }, collection: { products: {
      nodes: request.variables.merch === 'stickers' ? [{ id: 'sticker-1', isGiftCard: false }, { id: 'merch-1', isGiftCard: false }]
        : request.variables.after ? [{ id: 'merch-2', isGiftCard: false }] : [{ id: 'merch-1', isGiftCard: false }, { id: 'gift', isGiftCard: true }],
      pageInfo: request.variables.after || request.variables.merch === 'stickers' ? { hasNextPage: false, endCursor: null } : { hasNextPage: true, endCursor: 'page-2' },
    } },
  } }))
  const catalog = await api.getGiveawayCatalog()
  assert.equal(catalog.capsuleProductId, 'capsules')
  assert.deepEqual(Array.from(catalog.merchProductIds), ['merch-1', 'merch-2', 'sticker-1'])
  assert.equal(calls.length, 3)
  assert.equal(calls[1].variables.after, 'page-2')
  assert.equal(calls[2].variables.after, null)
  assert.equal(calls[2].variables.merch, 'stickers')
  await assert.rejects(setup({ data: { product: null, collection: null } }).api.getGiveawayCatalog(), /unavailable/)
  await assert.rejects(setup({ data: { product: { id: 'capsules' }, collection: { products: { nodes: [], pageInfo: { hasNextPage: true, endCursor: null } } } } }).api.getGiveawayCatalog(), /pagination is incomplete/)
})

test('unavailable sticker catalog prevents incomplete paid-order eligibility calculation', async () => {
  const { api } = setup(request => ({ data: { product: { id: 'capsules' }, collection: request.variables.merch === 'stickers' ? null
    : { products: { nodes: [{ id: 'merch-1', isGiftCard: false }], pageInfo: { hasNextPage: false, endCursor: null } } } } }))
  await assert.rejects(api.getGiveawayCatalog(), /unavailable/)
})

test('storefront merges original stickers by product ID without duplicating shared products', async () => {
  const shared = { id: 'sticker-1', handle: 'motion-sticker-pack' }
  const { api, calls } = setup(request => ({ data: { collection: { products: { nodes: request.variables.handle === 'stickers'
    ? [shared, { id: 'sticker-2', handle: 'motion-mafia-sticker-pack' }]
    : [{ id: 'merch-1', handle: 'preorder-crossbody-pouch' }, shared] } } } }))
  assert.deepEqual(Array.from(await api.getMerchProducts(), p => p.id), ['merch-1', 'sticker-1', 'sticker-2'])
  assert.deepEqual(calls.map(call => call.variables.handle), ['merch', 'stickers'])
})

test('main-shop checkout removes legacy ALLIN attribution without changing other attributes or items', async () => {
  const saved = { ...cart, attributes: [{ key: 'gift_message', value: 'Keep this' }, ...referralCode.referralAttributes('ALLIN')] }
  const { api, calls } = setup(request => request.query.includes('query Cart(') ? { data: { cart: saved } }
    : { data: { cartAttributesUpdate: { cart: { ...saved, attributes: request.variables.attributes }, userErrors: [] } } })
  const result = await api.ensureCartReferral(cart.id, 'ALLIN')
  assert.equal(referralCode.isBrendanCart(result.attributes), false)
  assert.equal(result.attributes.find(a => a.key === 'motion_ref').value, 'DIRECT')
  assert.equal(result.attributes.find(a => a.key === 'gift_message').value, 'Keep this')
  assert.ok(calls.every(call => !call.query.includes('cartLinesAdd')))
})

test('visiting Brendan cannot convert a preexisting main-shop cart into commission', async () => {
  const { api, calls } = setup({ data: { cart: { ...cart, attributes: [] } } }, undefined, 'ALLIN')
  await assert.rejects(api.ensureCartReferral(cart.id), /referral could not be confirmed/)
  assert.equal(calls.length, 1)
})

test('ALLIN creation requires both the code and source to be confirmed', async () => {
  const { api } = setup({ data: { cartCreate: { cart: { ...cart, attributes: [{ key: 'motion_ref', value: 'ALLIN' }] }, userErrors: [] } } }, undefined, 'ALLIN')
  await assert.rejects(api.createCart([]), /referral could not be confirmed/)
})

test('a promotion failure preserves the successful merchandise addition for a safe cart refresh', async () => {
  const added = { ...cart, discountCodes: [{ code: 'BF2026-ONCE35-5', applicable: true }], lines: { nodes: [{ id: 'mint-line', quantity: 5, merchandise: { id: 'gid://shopify/ProductVariant/42894249656391' }, sellingPlanAllocation: null }] } }
  let adds = 0
  const { api } = setup(request => {
    if (request.query.includes('mutation CartLinesAdd')) { adds++; return { data: { cartLinesAdd: { cart: added, userErrors: [] } } } }
    throw new Error('Temporary promotion outage')
  })
  const result = await api.addToCart(cart.id, [{ merchandiseId: 'gid://shopify/ProductVariant/42894249656391', quantity: 5 }])
  assert.equal(result.id, cart.id)
  assert.equal(result.lines.nodes[0].quantity, 5)
  assert.match(result.promotionError, /Refresh your cart/)
  assert.equal(adds, 1)
})


test('cart reads and mutations require no email or history lookup and keep contact details private', async () => {
  for (const email of [null, 'private@example.invalid']) {
    const apiCart = { ...cart, buyerIdentity: { email } }
    const { api, calls } = setup({ data: {
      cart: apiCart, cartCreate: { cart: apiCart, userErrors: [] },
      cartAttributesUpdate: { cart: apiCart, userErrors: [] },
    } })
    for (const result of [await api.getCart(cart.id), await api.createCart([]), await api.updateCartAttributes(cart.id, [])]) {
      assert.equal('buyerIdentity' in result, false)
      assert.equal('offerEmailProvided' in result, false)
      assert.doesNotMatch(JSON.stringify(result), /private@example/)
    }
    assert.equal(calls.length, 3)
    for (const call of calls) {
      assert.doesNotMatch(call.query, /buyerIdentity|customerByIdentifier|customerSegmentMembership/)
      assert.doesNotMatch(JSON.stringify(call.variables), /email|customer|segment/i)
    }
  }
})
