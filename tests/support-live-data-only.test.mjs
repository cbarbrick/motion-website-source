import assert from 'node:assert/strict'
import test from 'node:test'
import { createEntryLookupHandler } from '../lib/support-entries.ts'
import { createOrderLookupHandler } from '../lib/support-orders.ts'

function legacySettings(t) {
  for (const [key, value] of Object.entries({ NODE_ENV: 'development', SUPPORT_DEMO_EMAIL: 'customer@example.test' })) {
    const previous = process.env[key]
    process.env[key] = value
    t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous })
  }
}
const request = path => new Request(`http://localhost:3000/api/support/${path}?preview=1&email=customer@example.test`)

test('legacy demo settings and preview flags cannot fabricate entries or orders', async t => {
  legacySettings(t)
  const entryResult = { status: 'not_found', source: 'viralsweep' }
  const orderResult = { status: 'available', orders: [], hasMore: false, updatedAt: '2026-10-14T03:00:00Z' }
  let reads = 0
  const dependencies = { sessionEmail: async () => 'customer@example.test', rateLimit: async () => true }
  const entries = createEntryLookupHandler({ ...dependencies, lookup: async email => { assert.equal(email, 'customer@example.test'); reads++; return entryResult } })
  const orders = createOrderLookupHandler({ ...dependencies, lookup: async email => { assert.equal(email, 'customer@example.test'); reads++; return orderResult } })
  assert.deepEqual((await (await entries(request('entries'))).json()).summary, entryResult)
  assert.deepEqual((await (await orders(request('orders'))).json()).summary, orderResult)
  assert.equal(reads, 2)
})

test('previous demo email and preview parameters still require verification', async t => {
  legacySettings(t)
  const deps = { sessionEmail: async () => null, rateLimit: async () => assert.fail('No authenticated identity'), lookup: async () => assert.fail('Provider queried without verification') }
  for (const [path, handler] of [['entries', createEntryLookupHandler(deps)], ['orders', createOrderLookupHandler(deps)]]) {
    const response = await handler(request(path))
    assert.equal(response.status, 401)
    assert.equal(response.headers.get('cache-control'), 'no-store, private')
  }
})
