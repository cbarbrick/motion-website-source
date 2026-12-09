import test from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import { verifyShopifyHmac } from '../lib/shopify-webhook.ts'

function loadRoute(name, { databaseReady = true, secret = 'test-cron-secret', jobError = false } = {}) {
  const exports = {}, calls = []
  const source = ts.transpileModule(readFileSync(new URL(`../app/api/affiliate/${name}/route.ts`, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  const record = name => async () => { calls.push(name); if (jobError) throw new Error('test failure'); return {} }
  const mocks = {
    'next/server': { NextResponse: { json: (body, init) => Response.json(body, init) } },
    'node:crypto': crypto,
    '@/lib/shopify-webhook': { verifyShopifyHmac: (raw, hmac) => verifyShopifyHmac(raw, hmac, 'test-webhook-secret') },
    '@/lib/affiliate-db': { affDbReady: () => databaseReady },
    '@/lib/affiliate-commissions': { creditOrder: record('credit'), reverseOrder: record('refund') },
    '@/lib/affiliate-jobs': Object.fromEntries(['runAffiliateJobs', 'approvePendingCommissions', 'recalcTiers', 'buildPayouts'].map(name => [name, record(name)])),
  }
  runInNewContext(source, { exports, URL, Buffer, process: { env: { NODE_ENV: 'production', CRON_SECRET: secret } }, require: name => {
    if (!(name in mocks)) throw new Error(`Unexpected module ${name}`)
    return mocks[name]
  } })
  return { route: exports, calls }
}
function delivery(name, signed = true, payload) {
  const raw = JSON.stringify(payload === undefined ? { id: 123, order_id: 456, email: 'customer@example.invalid', line_items: [], refund_line_items: [{ subtotal: '10.00' }] } : payload)
  const signature = crypto.createHmac('sha256', 'test-webhook-secret').update(raw).digest('base64')
  return new Request(`https://example.invalid/api/affiliate/${name}`, { method: 'POST', body: raw, headers: { 'x-shopify-hmac-sha256': signed ? signature : 'invalid' } })
}

test('partner payment and refund deliveries remain retryable while the database is missing', async () => {
  for (const name of ['webhook', 'refund']) {
    const { route, calls } = loadRoute(name, { databaseReady: false })
    assert.equal((await route.POST(delivery(name, false))).status, 401)
    const response = await route.POST(delivery(name))
    assert.equal(response.status, 503)
    assert.equal((await response.json()).ok, false)
    assert.deepEqual(calls, [])
  }
})

test('refunds require event identity and valid amounts before adjusting commissions', async () => {
  for (const payload of [null, {}, { order_id: 456, refund_line_items: [] }, { id: 123, order_id: 456, refund_line_items: [{ subtotal: '-10' }] }, { id: 123, order_id: 456, refund_line_items: [null] }]) {
    const { route, calls } = loadRoute('refund')
    assert.equal((await route.POST(delivery('refund', true, payload))).status, 400)
    assert.deepEqual(calls, [])
  }
})

test('configured partner webhook handlers process signed requests and propagate failures', async () => {
  for (const name of ['webhook', 'refund']) {
    const { route, calls } = loadRoute(name)
    assert.equal((await route.POST(delivery(name))).status, 200)
    assert.equal(calls.length, 1)
    assert.equal((await loadRoute(name, { jobError: true }).route.POST(delivery(name))).status, 500)
  }
})

test('scheduled and manual partner jobs require the configured secret', async () => {
  for (const secret of [undefined, '', ' ', 'test-cron-secret']) {
    for (const path of ['', '?force=monthly', '?job=payouts']) {
      const { route, calls } = loadRoute('cron', { secret })
      const response = await route.GET(new Request(`https://example.invalid/api/affiliate/cron${path}`))
      assert.equal(response.status, 401)
      assert.deepEqual(calls, [])
    }
  }
  const { route, calls } = loadRoute('cron')
  const req = token => new Request('https://example.invalid/api/affiliate/cron', { headers: { Authorization: `Bearer ${token}` } })
  assert.equal((await route.GET(req('wrong-key'))).status, 401)
  assert.equal((await route.GET(req('test-cron-secret'))).status, 200)
  assert.deepEqual(calls, ['runAffiliateJobs'])
  const unavailable = loadRoute('cron', { databaseReady: false })
  assert.equal((await unavailable.route.GET(req('test-cron-secret'))).status, 503)
  assert.deepEqual(unavailable.calls, [])
})
