import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { purchaseEntryRate, FIFTY_ENTRY_START } from '../lib/purchase-entry-rate.ts'
import { GIVEAWAY_START, GIVEAWAY_END } from '../lib/campaign.ts'
import history from '../lib/data/giveaway-historical-rates.json' with { type: 'json' }

// Public examples only; production order history is intentionally omitted.
Object.assign(history.rates, { 'gid://shopify/Order/1': 5, 'gid://shopify/Order/2': 10, 'gid://shopify/Order/3': 25 })
after(() => { for (const key of Object.keys(history.rates)) delete history.rates[key] })

test('preserves recorded earlier promotional rates and avoids stacking backfills twice', () => {
  assert.equal(purchaseEntryRate({id:'gid://shopify/Order/1',createdAt:'2026-09-19T18:16:46Z'}),5)
  assert.equal(purchaseEntryRate({id:'gid://shopify/Order/2',createdAt:'2026-10-19T04:16:57Z'}),10)
  // This order already has a 25/$1 base plus a separately recorded 10/$1 backfill.
  // Its purchase rate remains 25, not an invented 30 or 35.
  assert.equal(purchaseEntryRate({id:'gid://shopify/Order/3',createdAt:'2026-10-19T04:16:57Z'}),25)
})

test('the confirmed launch is an inclusive instant, with no early midnight or timezone change', () => {
  const cutoff=Date.parse(FIFTY_ENTRY_START)
  const historicalId='gid://shopify/Order/3'
  assert.equal(purchaseEntryRate({id:historicalId,createdAt:new Date(cutoff-1).toISOString()}),25)
  assert.equal(purchaseEntryRate({id:'new-order',createdAt:new Date(cutoff).toISOString()}),50)
  assert.equal(purchaseEntryRate({id:'new-order',createdAt:'2026-11-02T17:40:27.161-05:00'}),50)
  assert.equal(purchaseEntryRate({id:historicalId,createdAt:'2026-11-02T00:00:00-05:00'}),25)
})

test('campaign boundaries, missing records and invalid dates never invent historical entries', () => {
  assert.equal(purchaseEntryRate({id:'none',createdAt:new Date(Date.parse(GIVEAWAY_START)-1).toISOString()}),0)
  assert.equal(purchaseEntryRate({id:'new',createdAt:GIVEAWAY_END}),50)
  assert.equal(purchaseEntryRate({id:'none',createdAt:new Date(Date.parse(GIVEAWAY_END)+1).toISOString()}),0)
  assert.throws(()=>purchaseEntryRate({id:'none',createdAt:GIVEAWAY_START}),/Historical/)
  assert.throws(()=>purchaseEntryRate({id:'none',createdAt:'invalid'}),/Invalid/)
})

test('the example history contains only supported rates', () => {
  assert.equal(history.cutoff,FIFTY_ENTRY_START)
  assert.equal(Object.keys(history.rates).length,3)
  for(const [id,rate] of Object.entries(history.rates)) {
    assert.match(id,/^gid:\/\/shopify\/Order\/\d+$/)
    assert.ok([5,10,25].includes(rate))
  }
})
