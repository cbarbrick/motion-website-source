import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { PGlite } from '@electric-sql/pglite'
import ts from 'typescript'

function load(file, mocks) {
  const exports = {}
  const source = ts.transpileModule(readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  runInNewContext(source, { exports, process: { env: { DATABASE_URL: 'test-only' } }, require: name => {
    if (!(name in mocks)) throw new Error(`Unexpected import ${name}`)
    return mocks[name]
  } })
  return exports
}

test('partner refunds are atomic and idempotent in isolated Postgres', { timeout: 30_000 }, async t => {
  const database = new PGlite()
  await database.waitReady
  t.after(() => database.close())
  const sql = async (parts, ...params) => (await database.query(parts.reduce((query, part, i) => query + (i ? `$${i}` : '') + part, ''), params)).rows
  const db = load('lib/affiliate-db.ts', { '@neondatabase/serverless': { neon: () => sql } })
  const { reverseOrder } = load('lib/affiliate-commissions.ts', {
    './contract-referral': {}, './contract-commissions': { reverseContractOrder: async () => 0 }, './affiliate-db': db, './affiliate-fraud': {}, './affiliate-notify': {}, './affiliate-email': {},
  })
  await db.ensureAffiliateSchema()
  await sql`INSERT INTO affiliates (id, code, email) VALUES ('partner', 'PARTNER', 'partner@example.invalid')`
  async function seed(order, status = 'pending') {
    await sql`INSERT INTO affiliate_commissions (shopify_order_id, affiliate_id, kind, basis_amount, rate, amount, status)
      VALUES (${order}, 'partner', 'sale', 100, 15, 15, ${status})`
  }
  const refund = (order, id, amount) => reverseOrder({ shopifyOrderId: order, shopifyRefundId: id, refundedProductAmount: amount })
  const commission = async order => (await sql`SELECT amount, status, reversed_at FROM affiliate_commissions WHERE shopify_order_id = ${order}`)[0]

  await t.test('duplicate and concurrent deliveries apply a refund only once', async () => {
    await seed('100', 'approved')
    const results = await Promise.all(Array.from({ length: 4 }, () => refund('100', 'refund-1', 20)))
    assert.equal(results.reduce((sum, result) => sum + result.rowsAffected, 0), 1)
    assert.equal(Number((await commission('100')).amount), 12)
    assert.equal((await commission('100')).status, 'approved')
    assert.equal((await refund('100', 'refund-1', 20)).rowsAffected, 0)
  })

  await t.test('different partial refunds accumulate and cannot reduce a commission below zero', async () => {
    await refund('100', 'refund-2', 30)
    assert.equal(Number((await commission('100')).amount), 7.5)
    await refund('100', 'refund-3', 100)
    const row = await commission('100')
    assert.equal(Number(row.amount), 0)
    assert.equal(row.status, 'reversed')
    assert.ok(row.reversed_at)
  })

  await t.test('paid commissions and zero-dollar shipping-only refunds remain unchanged', async () => {
    await seed('200', 'paid')
    assert.equal((await refund('200', 'refund-4', 100)).rowsAffected, 0)
    assert.equal(Number((await commission('200')).amount), 15)
    await seed('300')
    assert.equal((await refund('300', 'refund-5', 0)).rowsAffected, 0)
    assert.equal(Number((await commission('300')).amount), 15)
    await assert.rejects(refund('300', '', 10), /Valid refund ID/)
    await assert.rejects(refund('300', 'bad-amount', -10), /Valid refund ID/)
  })

  await t.test('a failed commission update rolls back the deduplication record so retry can succeed', async () => {
    await seed('400')
    await database.exec("ALTER TABLE affiliate_commissions ADD CONSTRAINT simulate_failure CHECK (shopify_order_id <> '400' OR amount >= 14)")
    await assert.rejects(refund('400', 'refund-retry', 20))
    assert.equal((await sql`SELECT * FROM affiliate_refund_adjustments WHERE shopify_refund_id = 'refund-retry'`).length, 0)
    assert.equal(Number((await commission('400')).amount), 15)
    await database.exec('ALTER TABLE affiliate_commissions DROP CONSTRAINT simulate_failure')
    assert.equal((await refund('400', 'refund-retry', 20)).rowsAffected, 1)
    assert.equal(Number((await commission('400')).amount), 12)
  })
})
