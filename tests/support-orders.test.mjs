import assert from 'node:assert/strict'
import test from 'node:test'
import { createShopifyOrderReader } from '../lib/support-shopify.ts'
import { createOrderLookupHandler } from '../lib/support-orders.ts'
import { GET as actualLookup } from '../app/api/support/orders/route.ts'

const config = { clientId: 'offline-client', clientSecret: 'offline-secret' }
const money = amount => ({ presentmentMoney: { amount, currencyCode: 'USD' } })
const order = {
  id: 'gid://shopify/Order/1', name: '#1001', email: 'customer@example.test', createdAt: '2026-10-01T12:00:00Z', cancelledAt: null,
  displayFinancialStatus: 'PARTIALLY_REFUNDED', displayFulfillmentStatus: 'FULFILLED',
  totalPriceSet: money('45.25'), totalReceivedSet: money('45.25'), totalRefundedSet: money('10.00'),
  fulfillments: [{ displayStatus: 'IN_TRANSIT', trackingInfo: [{ company: 'UPS', number: 'TEST-TRACKING', url: 'https://www.ups.com/track?tracknum=TEST' }] }],
}
const token = () => Response.json({ access_token: 'offline-token', expires_in: 86400, scope: 'read_orders,read_fulfillments' })
const result = (nodes = [order], hasNextPage = false) => Response.json({ data: { orders: { nodes, pageInfo: { hasNextPage } } } })
const request = () => new Request('https://motion.example.test/api/support/orders?email=someone-else@example.test&order_id=other')

test('orders use only a verified session, private responses, and server-selected identity', async () => {
  const fail = async () => assert.fail('Private dependency should not be called')
  const blocked = createOrderLookupHandler({ sessionEmail: async () => null, rateLimit: fail, lookup: fail })
  assert.equal((await blocked(request())).status, 401)
  const handler = createOrderLookupHandler({ sessionEmail: async () => 'customer@example.test', rateLimit: async (key, limit, seconds) => {
    assert.equal(key, 'orders:email:customer@example.test'); assert.equal(limit, 10); assert.equal(seconds, 60); return true
  }, lookup: async email => { assert.equal(email, 'customer@example.test'); return { status: 'available', orders: [], hasMore: false, updatedAt: '2026-10-13T12:00:00Z' } } })
  const response = await handler(request())
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'no-store, private')
  assert.equal(response.headers.get('vary'), 'Cookie')
  assert.equal((await response.json()).accountLabel, 'c•••@example.test')
})

test('orders reject cross-site and throttled requests without fetching Shopify', async () => {
  const handler = createOrderLookupHandler({ sessionEmail: async () => 'customer@example.test', rateLimit: async () => false, lookup: async () => assert.fail('Shopify reached') })
  assert.equal((await handler(new Request(request(), { headers: { 'Sec-Fetch-Site': 'cross-site' } }))).status, 403)
  const response = await handler(request())
  assert.equal(response.status, 429); assert.equal(response.headers.get('retry-after'), '60')
})

test('real order route never reaches Shopify without a verified cookie', async t => {
  t.mock.method(globalThis, 'fetch', () => assert.fail('Unexpected network'))
  assert.equal((await actualLookup(request())).status, 401)
})

test('read-only order adapter pins Motion, exact-matches owners and keeps money values separate', async () => {
  const calls = []
  const lookup = createShopifyOrderReader(config, async (url, init) => {
    calls.push(url)
    assert.equal(new URL(url).hostname, 'xj6z14-1c.myshopify.com')
    assert.equal(init.redirect, 'error'); assert.equal(init.cache, 'no-store'); assert.ok(init.signal instanceof AbortSignal)
    const body = JSON.parse(init.body)
    if (url.endsWith('/access_token')) { assert.equal(body.client_secret, config.clientSecret); return token() }
    assert.match(url, /2026-10\/graphql\.json$/)
    assert.match(body.query, /^query SupportOrders/); assert.ok(!body.query.includes('mutation'))
    assert.equal(init.headers['X-Shopify-Access-Token'], 'offline-token')
    assert.equal(body.variables.query, 'email:"customer@example.test" created_at:>=2026-08-14T12:00:00.000Z')
    assert.ok(!JSON.stringify(body).includes(config.clientSecret))
    return result([{ ...order, email: 'other-customer@example.test', name: 'OTHER PRIVATE ORDER' }, { ...order, email: 'CUSTOMER@example.test' }], true)
  }, () => Date.parse('2026-10-13T12:00:00Z'))
  const summary = await lookup('Customer@example.test')
  assert.equal(summary.status, 'available'); assert.equal(summary.orders.length, 1); assert.equal(summary.hasMore, true)
  assert.deepEqual(summary.orders[0].total, { amount: '45.25', currency: 'USD' })
  assert.equal(summary.orders[0].received.amount, '45.25'); assert.equal(summary.orders[0].refunded.amount, '10.00')
  assert.equal(summary.orders[0].shipments[0].tracking[0].company, 'UPS')
  assert.ok(!JSON.stringify(summary).includes('@')); assert.ok(!JSON.stringify(summary).includes('offline-token'))
  assert.ok(!JSON.stringify(summary).includes('OTHER PRIVATE ORDER'))
  await lookup('customer@example.test')
  assert.equal(calls.filter(url => url.endsWith('/access_token')).length, 1)
})

test('invalid inputs never fetch and unsafe tracking URLs are not returned', async () => {
  const invalid = createShopifyOrderReader(config, async () => assert.fail('Network'))
  for (const value of ['', 'bad email', 'a" OR email:*@example.test', 'a\\b@example.test']) assert.equal((await invalid(value)).status, 'unavailable')
  for (const url of ['javascript:alert(1)', 'http://tracking.example.test', 'https://user:password@tracking.example.test', 'https://127.0.0.1/private']) {
    const lookup = createShopifyOrderReader(config, async endpoint => endpoint.endsWith('/access_token') ? token() : result([{ ...order, fulfillments: [{ displayStatus: null, trackingInfo: [{ company: 'Carrier', number: '123', url }] }] }]))
    const summary = await lookup('customer@example.test')
    assert.equal(summary.orders[0].shipments[0].tracking[0].url, null)
  }
})

test('malformed or denied Shopify responses never become a fake zero order balance', async () => {
  const cases = [
    () => Response.json({ errors: [{ message: 'PRIVATE PROVIDER TEXT' }], data: { orders: { nodes: [] } } }),
    () => result([{ ...order, totalPriceSet: money('not-a-number') }]),
    () => result([{ ...order, email: null }]),
    () => result([{ ...order, totalRefundedSet: money('-1.00') }]),
    () => new Response('PRIVATE TEXT', { status: 403 }),
    () => new Response('x'.repeat(256 * 1024 + 1)),
    () => Response.json({ data: { orders: { nodes: [] } } }),
  ]
  for (const makeResponse of cases) {
    const lookup = createShopifyOrderReader(config, async endpoint => endpoint.endsWith('/access_token') ? token() : makeResponse())
    assert.deepEqual(await lookup('customer@example.test'), { status: 'unavailable' })
  }
})

test('the order reader bounds the whole network operation to twelve seconds', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const lookup = createShopifyOrderReader(config, async (_url, init) => new Promise((_resolve, reject) => {
    init.signal.addEventListener('abort', () => reject(new Error('TIMEOUT PRIVATE TEXT')), { once: true })
  }))
  const pending = lookup('customer@example.test')
  t.mock.timers.tick(12_000)
  assert.deepEqual(await pending, { status: 'unavailable' })
})

test('order API failures are generic and never disclose credentials', async () => {
  for (const value of ['not_configured', 'unavailable', 'throw']) {
    const handler = createOrderLookupHandler({ sessionEmail: async () => 'customer@example.test', rateLimit: async () => true, lookup: async () => {
      if (value === 'throw') throw new Error('PRIVATE SECRET')
      return { status: value }
    } })
    const response = await handler(request())
    assert.equal(response.status, 503); assert.ok(!(await response.text()).includes('SECRET'))
  }
})
