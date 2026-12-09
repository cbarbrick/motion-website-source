import assert from 'node:assert/strict'
import test from 'node:test'
import { createEntryLookupHandler } from '../lib/support-entries.ts'
import { GET as actualLookup } from '../app/api/support/entries/route.ts'
import { GET as retiredLookup } from '../app/api/giveaway/entries/route.ts'

const request = () => new Request('http://localhost:3000/api/support/entries?email=other@example.test')
const summary = { status: 'available', source: 'viralsweep', entries: 42, totalRecordedEntries: 4200, oddsBasis: 'recorded_entries_estimate', winChancePercent: 1, oddsUnavailableReason: null, updatedAt: '2026-01-01T00:00:00.000Z' }

test('unauthenticated callers never query ViralSweep, even with a supplied email', async () => {
  const fail = async () => { assert.fail('Unauthenticated request reached a private dependency') }
  const handler = createEntryLookupHandler({ sessionEmail: async () => null, rateLimit: fail, lookup: fail })
  const response = await handler(request())
  assert.equal(response.status, 401)
  assert.equal(response.headers.get('cache-control'), 'no-store, private')
})

test('the verified session exclusively selects the provider record', async () => {
  const handler = createEntryLookupHandler({
    sessionEmail: async () => 'verified@example.test',
    rateLimit: async (key, limit, seconds) => {
      assert.equal(key, 'entries:email:verified@example.test')
      assert.equal(limit, 10); assert.equal(seconds, 60)
      return true
    },
    lookup: async email => { assert.equal(email, 'verified@example.test'); return summary },
  })
  const response = await handler(request())
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('vary'), 'Cookie')
  assert.deepEqual(await response.json(), { ok: true, accountLabel: 'v•••@example.test', summary })
})

test('throttled and cross-site requests never reach the provider', async () => {
  const handler = createEntryLookupHandler({ sessionEmail: async () => 'verified@example.test', rateLimit: async () => false, lookup: async () => assert.fail('Provider queried') })
  const limited = await handler(request())
  assert.equal(limited.status, 429)
  assert.equal(limited.headers.get('retry-after'), '60')
  assert.equal((await limited.json()).authenticated, true)
  const crossSite = await handler(new Request(request(), { headers: { 'Sec-Fetch-Site': 'cross-site' } }))
  assert.equal(crossSite.status, 403)
})

test('missing data and failures never become fabricated zero entries or disclose upstream errors', async () => {
  for (const status of ['not_found', 'not_configured', 'unavailable', 'throws']) {
    const handler = createEntryLookupHandler({ sessionEmail: async () => 'verified@example.test', rateLimit: async () => true, lookup: async () => {
      if (status === 'throws') throw new Error('SECRET / customer data')
      return { status, source: 'viralsweep' }
    } })
    const response = await handler(request())
    const body = await response.json()
    assert.equal(response.status, status === 'not_found' ? 200 : 503)
    assert.ok(!JSON.stringify(body).includes('SECRET'))
    assert.equal(body.entries, undefined)
    if (status === 'not_found') assert.equal(body.summary.status, 'not_found')
    else assert.equal(body.authenticated, true)
  }
})

test('real routes fail closed without a cookie and reject public email ledger GET requests', async t => {
  const network = t.mock.method(globalThis, 'fetch', () => assert.fail('Unexpected network'))
  assert.equal((await actualLookup(request())).status, 401)
  const retired = await retiredLookup(request())
  assert.equal(retired.status, 405)
  assert.equal((await retired.json()).ok, false)
  assert.equal(network.mock.callCount(), 0)
})

test('verified purchases can show an estimate even when ViralSweep has no record or fails', async () => {
  const purchaseEstimate = { status:'available', source:'shopify', entries:4850, eligibleSpend:98.1, orderCount:2, entriesPerDollar:50, subscriberSince:'2026-09-19', updatedAt:'2026-11-10' }
  for (const status of ['not_found','unavailable']) {
    const handler=createEntryLookupHandler({sessionEmail:async()=>'verified@example.test',rateLimit:async()=>true,
      lookup:async()=>({status,source:'viralsweep'}), estimate:async email=>{assert.equal(email,'verified@example.test');return purchaseEstimate}})
    const response=await handler(request())
    assert.equal(response.status,200)
    const data=await response.json()
    assert.deepEqual(data.purchaseEstimate,purchaseEstimate)
    assert.equal(data.summary.status,status)
  }
})

test('estimates never query unverified identities and failures never fabricate zero',async()=>{
  const unauthorized=createEntryLookupHandler({sessionEmail:async()=>null,rateLimit:async()=>assert.fail(),lookup:async()=>assert.fail(),estimate:async()=>assert.fail()})
  assert.equal((await unauthorized(request())).status,401)
  const handler=createEntryLookupHandler({sessionEmail:async()=>'verified@example.test',rateLimit:async()=>true,lookup:async()=>summary,estimate:async()=>{throw Error('PRIVATE')}})
  const result=await (await handler(request())).json()
  assert.equal(result.summary.entries,42)
  assert.deepEqual(result.purchaseEstimate,{status:'unavailable',source:'shopify'})
  assert.ok(!JSON.stringify(result).includes('PRIVATE'))
})
