import test from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import * as products from '../lib/giveaway-products.ts'

const source = ts.transpileModule(readFileSync(new URL('../app/api/giveaway/webhook/route.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
}).outputText
function setup({ catalogError = false, ledgerError = false, databaseReady = true } = {}) {
  const exports = {}, recorded = []
  let catalogCalls = 0
  runInNewContext(source, {
    exports, Buffer, process: { env: { SHOPIFY_WEBHOOK_SECRET: 'test-secret' } },
    require: name => {
      if (name === 'node:crypto') return crypto
      if (name === 'next/server') return { NextResponse: { json: (body, init) => Response.json(body, init) } }
      if (name === '@/lib/giveaway-products') return products
      if (name === '@/lib/shopify') return { getGiveawayCatalog: async () => {
        catalogCalls++
        if (catalogError) throw new Error('catalog unavailable')
        return { capsuleProductId: '2', merchProductIds: ['3'] }
      } }
      if (name === '@/lib/giveaway-db') return { dbReady: () => databaseReady, recordOrder: async order => {
        if (ledgerError) throw new Error('retry transaction')
        recorded.push(order)
        return { counted: true, entries: 0 }
      } }
      throw new Error(`Unexpected import ${name}`)
    },
  })
  return { route: exports, recorded, catalogCalls: () => catalogCalls }
}
const paid = {
  id: 123, email: 'CUSTOMER@EXAMPLE.INVALID', financial_status: 'paid', created_at: '2026-10-20T20:00:00Z', subtotal_price: '90.00', total_price: '100.00',
  line_items: [{ product_id: 2, quantity: 1, price: '30.00' }, { product_id: 3, quantity: 1, price: '40.00' }, { product_id: 1, quantity: 1, price: '20.00' }],
}
function request(body, signed = true) {
  const raw = typeof body === 'string' ? body : JSON.stringify(body)
  const signature = crypto.createHmac('sha256', 'test-secret').update(raw).digest('base64')
  return new Request('https://example.invalid/api/giveaway/webhook', { method: 'POST', body: raw, headers: { 'x-shopify-hmac-sha256': signed ? signature : 'bad' } })
}

test('only signed, real paid orders can reach the entry ledger', async () => {
  const { route, recorded, catalogCalls } = setup()
  assert.equal((await route.POST(request(paid, false))).status, 401)
  assert.equal((await route.POST(request('not-json'))).status, 400)
  assert.equal((await route.POST(request(null))).status, 400)
  for (const extra of [{ financial_status: 'pending' }, { test: true }]) {
    assert.equal((await (await route.POST(request({ ...paid, ...extra }))).json()).skipped, 'not a real paid order')
  }
  assert.equal(recorded.length, 0)
  assert.equal(catalogCalls(), 0)
})

test('one-time capsule/merch spend reaches the ledger separately, never marked as a subscription', async () => {
  const { route, recorded } = setup()
  assert.equal((await route.POST(request(paid))).status, 200)
  assert.equal(recorded[0].email, 'customer@example.invalid')
  assert.equal(recorded[0].isSubscription, false)
  assert.equal(recorded[0].subscriptionSubtotal, 0)
  assert.equal(recorded[0].subscriberProductSubtotal, 70)
  assert.equal(recorded[0].subtotal, 90)
})

test('a subscription in the same paid cart is passed through for subscriber qualification', async () => {
  const { route, recorded } = setup()
  const subscription = { ...paid.line_items[2], selling_plan_id: 456 }
  await route.POST(request({ ...paid, line_items: [...paid.line_items.slice(0, 2), subscription] }))
  assert.equal(recorded[0].isSubscription, true)
  assert.equal(recorded[0].subscriptionSubtotal, 20)
  assert.equal(recorded[0].subscriberProductSubtotal, 70)
})

test('catalog and ledger failures return retryable errors instead of acknowledging lost entries', async () => {
  for (const options of [{ catalogError: true }, { ledgerError: true }]) {
    const { route, recorded } = setup(options)
    const response = await route.POST(request(paid))
    assert.equal(response.status, 500)
    assert.equal((await response.json()).ok, false)
    assert.equal(recorded.length, 0)
  }
})

test('missing database keeps signed giveaway orders retryable without calling the catalog', async () => {
  const { route, recorded, catalogCalls } = setup({ databaseReady: false })
  assert.equal((await route.POST(request(paid, false))).status, 401)
  const response = await route.POST(request(paid))
  assert.equal(response.status, 503)
  assert.equal((await response.json()).ok, false)
  assert.equal(recorded.length, 0)
  assert.equal(catalogCalls(), 0)
})
