import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import { standardCheckoutUrl, checkoutUrlForCart } from '../lib/checkout-url.ts'

const source = ts.transpileModule(readFileSync(new URL('../lib/start-checkout.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText
const cart = {
  checkoutUrl: 'https://checkout.example/review', totalQuantity: 3, discountCodes: [],
  cost: { totalAmount: { amount: '25.17' } },
  lines: { nodes: [{ merchandise: { id: 'mint', product: { title: 'MOTION' } } }] },
}
function setup(analyticsFails = false) {
  const events = [], navigations = [], commerce = [], reviewed = [], exports = {}
  runInNewContext(source, {
    exports,
    require: id => id === './cart-session' ? { openCart: cart => reviewed.push(cart) } : id === './checkout-url' ? { standardCheckoutUrl, checkoutUrlForCart } : id === './klaviyo'
      ? { klCartProperties: data => ({ $value: Number(data.cost.totalAmount.amount) }), klTrack: (...args) => { if (analyticsFails) throw new Error('Blocked analytics'); events.push(args) } }
      : id === './commerce-events'
        ? { trackCheckout: data => { if (analyticsFails) throw new Error('Blocked analytics'); commerce.push(data) } }
        : { snapStartCheckout: data => events.push(data) },
    window: { location: { assign: url => navigations.push(url) } },
  })
  return { start: exports.startCheckout, events, navigations, commerce, reviewed }
}
test('quick buy opens cart review for applied discounts and full savings before Shopify', () => {
  const result = setup()
  result.start(cart)
  assert.deepEqual(result.navigations, [])
  assert.deepEqual(result.reviewed, [cart])
  assert.deepEqual(result.events, [])
  assert.deepEqual(result.commerce, [])
})
test('blocked optional analytics cannot prevent checkout navigation', () => {
  const result = setup(true)
  result.start(cart)
  assert.deepEqual(result.reviewed, [cart])
  assert.deepEqual(result.navigations, [])
})

test('standard checkout preserves cart/session parameters and removes only forced Shop Pay', () => {
  const original = 'https://shop.motionpouches.com/cart/c/test-cart?key=test%2Fkey%2Bvalue&discount=STEVE&payment=shop_pay&skip_shop_pay=false'
  const url = new URL(standardCheckoutUrl(original))
  assert.equal(url.hostname, 'shop.motionpouches.com')
  assert.equal(url.pathname, '/cart/c/test-cart')
  assert.equal(url.searchParams.get('key'), 'test/key+value')
  assert.equal(url.searchParams.get('discount'), 'STEVE')
  assert.equal(url.searchParams.get('payment'), null)
  assert.equal(url.searchParams.get('skip_shop_pay'), 'true')
  assert.equal(standardCheckoutUrl(url.toString()), url.toString())
})


test('first-subscription shoppers go directly to checkout with the same session and discount', () => {
  const checkoutUrl = 'https://shop.motionpouches.com/cart/c/same-cart?key=test%2Fkey%2Bvalue&discount=BF2026-FIRST50-5'
  const campaignCart = { ...cart, checkoutUrl, discountCodes: [{ code: 'BF2026-FIRST50-5', applicable: true }] }
  const destination = new URL(checkoutUrlForCart(campaignCart))
  assert.equal(destination.origin, 'https://shop.motionpouches.com')
  assert.equal(destination.pathname, '/cart/c/same-cart')
  assert.equal(destination.searchParams.get('key'), 'test/key+value')
  assert.equal(destination.searchParams.get('discount'), 'BF2026-FIRST50-5')
  assert.equal(destination.searchParams.get('skip_shop_pay'), 'true')
  assert.equal(checkoutUrlForCart({ ...campaignCart, discountCodes: [{ code: 'BF2026-ONCE35-5' }] }), standardCheckoutUrl(checkoutUrl))
  const result = setup()
  result.start(campaignCart)
  assert.deepEqual(result.reviewed, [campaignCart])
  assert.deepEqual(result.navigations, [])
})
