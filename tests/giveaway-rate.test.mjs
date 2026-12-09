import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import { PGlite } from '@electric-sql/pglite'
import * as campaign from '../lib/campaign.ts'

const source = ts.transpileModule(readFileSync(new URL('../lib/giveaway-db.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText

async function ledger(t) {
  const db = new PGlite(), exports = {}
  t.after(() => db.close())
  let failTransaction = false
  const sql = (parts, ...values) => {
    const query = parts.reduce((text, part, i) => text + (i ? `$${i}` : '') + part, '')
    return { query, values, then: (resolve, reject) => db.query(query, values).then(result => result.rows).then(resolve, reject) }
  }
  sql.transaction = (queries, options) => {
    assert.equal(options.isolationLevel, 'Serializable')
    return db.transaction(async tx => {
      const results = []
      for (const query of queries) {
        if (failTransaction && query.query.includes('INSERT INTO entrants')) throw new Error('simulated database failure')
        results.push((await tx.query(query.query, query.values)).rows)
      }
      return results
    })
  }
  runInNewContext(source, {
    exports, process: { env: { DATABASE_URL: 'test-only', GIVEAWAY_ENTRY_BASIS: 'total' } },
    require: name => {
      if (name === './campaign') return campaign
      if (name === '@neondatabase/serverless') return { neon: () => sql }
      throw new Error(`Unexpected import: ${name}`)
    },
  })
  await exports.ensureSchema()
  return { api: exports, db, fail: value => { failTransaction = value } }
}
const order = (id, extra = {}) => ({
  shopifyOrderId: id, email: 'customer@example.invalid', subtotal: 25.17, total: 35.17,
  isSubscription: false, subscriptionSubtotal: 0, subscriberProductSubtotal: 0,
  orderCreatedAt: '2026-10-20T20:00:00Z', ...extra,
})

test('ledger and storefront agree on whole eligible dollars; tax/total env cannot inflate awards', async t => {
  const { api } = await ledger(t)
  assert.equal(api.ENTRIES_PER_DOLLAR, 50)
  assert.equal(api.ENTRY_BASIS, 'subtotal')
  for (const date of ['2026-10-20T20:00:00Z', '2026-10-22T12:00:00Z']) {
    for (const [subtotal, expected] of [[25.17, 1250], [29.97, 1450], [38.95, 1900], [44.95, 2200]]) {
      assert.equal(api.entriesFor(subtotal, subtotal + 10, new Date(date)), expected)
      assert.equal(api.entriesFor(subtotal, subtotal + 10, new Date(date)), campaign.subscriptionEntries(subtotal, new Date(date)))
    }
  }
})

test('subscriber one-time capsules and merch earn 50; earlier purchases and one-time pouches earn zero', async t => {
  const { api } = await ledger(t)
  assert.equal((await api.recordOrder(order('before', { subscriberProductSubtotal: 25.17, orderCreatedAt: '2026-10-19T12:00:00Z' }))).entries, 0)
  assert.equal((await api.recordOrder(order('subscription', { isSubscription: true, subscriptionSubtotal: 25.17 }))).entries, 1250)
  assert.equal((await api.recordOrder(order('capsules', { email: ' CUSTOMER@EXAMPLE.INVALID ', subscriberProductSubtotal: 29.97, subtotal: 29.97, orderCreatedAt: '2026-10-21T12:00:00Z' }))).entries, 1450)
  assert.equal((await api.recordOrder(order('merch', { subscriberProductSubtotal: 14.58, subtotal: 14.58, orderCreatedAt: '2026-10-22T12:00:00Z' }))).entries, 700)
  assert.equal((await api.recordOrder(order('pouches'))).entries, 0)
  assert.equal((await api.recordOrder(order('other-email', { email: 'other@example.invalid', subscriberProductSubtotal: 25.17 }))).entries, 0)
  assert.equal((await api.getEntrant('customer@example.invalid')).entries, 3400)
})

test('same-cart subscription unlocks capsule/merch lines; combined eligible cents are floored once', async t => {
  const { api } = await ledger(t)
  const result = await api.recordOrder(order('mixed', { subtotal: 99, total: 109, isSubscription: true, subscriptionSubtotal: 25.70, subscriberProductSubtotal: 14.58 }))
  assert.equal(result.entries, 2000) // floor(40.28) × 50; not the $99 cart or separately floored lines
})

test('delayed subscription delivery reconciles later purchases, never purchases from before subscription', async t => {
  const { api, db } = await ledger(t)
  await api.recordOrder(order('old-purchase', { subscriberProductSubtotal: 25.17, orderCreatedAt: '2026-10-19T12:00:00Z' }))
  await api.recordOrder(order('later-purchase', { subscriberProductSubtotal: 25.17, orderCreatedAt: '2026-10-21T12:00:00Z' }))
  assert.equal((await api.getEntrant('customer@example.invalid')).entries, 0)
  await api.recordOrder(order('delayed-subscription', { isSubscription: true, subscriptionSubtotal: 25.17 }))
  assert.deepEqual((await db.query('SELECT shopify_order_id, entries FROM orders ORDER BY shopify_order_id')).rows, [
    { shopify_order_id: 'delayed-subscription', entries: 1250 }, { shopify_order_id: 'later-purchase', entries: 1250 }, { shopify_order_id: 'old-purchase', entries: 0 },
  ])
  assert.equal((await api.getEntrant('customer@example.invalid')).entries, 2500)
})

test('retries and a failed totals write cannot duplicate or lose entries', async t => {
  const { api, db, fail } = await ledger(t)
  const paid = order('retry', { isSubscription: true, subscriptionSubtotal: 25.17 })
  fail(true)
  await assert.rejects(api.recordOrder(paid), /simulated database failure/)
  assert.equal((await db.query('SELECT * FROM orders')).rows.length, 0)
  fail(false)
  assert.equal((await api.recordOrder(paid)).counted, true)
  const duplicate = await api.recordOrder(paid)
  assert.equal(duplicate.counted, false)
  assert.equal(duplicate.entries, 1250)
  assert.equal((await api.getEntrant(paid.email)).entries, 1250)
  assert.equal((await api.getEntrant(paid.email)).orders, 1)
})

test('an existing subscription qualifies the customer without rewriting its historical award', async t => {
  const { api, db } = await ledger(t)
  await db.query(`INSERT INTO orders (shopify_order_id,email,subtotal,total,entries,is_subscription,order_created_at)
    VALUES ('legacy','customer@example.invalid',25.17,35.17,125,true,'2026-09-01T12:00:00Z')`)
  assert.equal((await api.recordOrder(order('new-merch', { subscriberProductSubtotal: 25.17 }))).entries, 1250)
  assert.equal((await db.query("SELECT entries FROM orders WHERE shopify_order_id='legacy'")).rows[0].entries, 125)
  assert.equal((await api.getEntrant('customer@example.invalid')).entries, 1375)
})

test('orders recorded at 25 keep their rate and award when the current offer increases to 50', async t => {
  const { api, db } = await ledger(t)
  await db.query(`INSERT INTO orders (shopify_order_id,email,subtotal,total,entries,is_subscription,
    order_created_at,subscription_subtotal,subscriber_product_subtotal,entry_rate)
    VALUES ('prior-offer','customer@example.invalid',25.17,35.17,625,true,
      '2026-10-20T20:00:00Z',25.17,0,25)`)
  assert.equal((await api.recordOrder(order('current-offer', {
    subscriberProductSubtotal: 25.17, orderCreatedAt: '2026-11-02T12:00:00Z',
  }))).entries, 1250)
  const retry = await api.recordOrder(order('prior-offer', { isSubscription: true, subscriptionSubtotal: 25.17 }))
  assert.equal(retry.counted, false)
  assert.equal(retry.entries, 625)
  assert.deepEqual((await db.query('SELECT shopify_order_id, entry_rate, entries FROM orders ORDER BY shopify_order_id')).rows, [
    { shopify_order_id: 'current-offer', entry_rate: 50, entries: 1250 },
    { shopify_order_id: 'prior-offer', entry_rate: 25, entries: 625 },
  ])
  assert.equal((await api.getEntrant('customer@example.invalid')).entries, 1875)
})

test('entry window and invalid data cannot award purchases', async t => {
  const { api } = await ledger(t)
  for (const [id, date] of [['pre', '2026-09-01T00:00:00Z'], ['post', '2026-11-13T05:00:00Z']]) {
    assert.equal((await api.recordOrder(order(id, { isSubscription: true, subscriptionSubtotal: 25.17, subscriberProductSubtotal: 30, orderCreatedAt: date }))).entries, 0)
  }
  await assert.rejects(api.recordOrder(order('invalid', { orderCreatedAt: null })), /valid created_at/)
  await assert.rejects(api.recordOrder(order('invalid', { subscriberProductSubtotal: -1 })), /valid nonnegative/)
  await assert.rejects(api.recordOrder(order('invalid', { subscriberProductSubtotal: NaN })), /valid nonnegative/)
  await assert.rejects(api.recordOrder(order('invalid', { subscriptionSubtotal: 25 })), /requires a subscription/)
})
