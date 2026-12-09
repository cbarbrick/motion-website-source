import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { estimatePurchaseEntries } from '../lib/purchase-entry-estimate.ts'
import { SHIPPING_PROTECTION } from '../lib/shipping-protection.ts'
import history from '../lib/data/giveaway-historical-rates.json' with { type: 'json' }
// Fictional historical records for this isolated test process.
Object.assign(history.rates, { 'gid://shopify/Order/10000': 5, 'gid://shopify/Order/10001': 10 })
after(() => { delete history.rates['gid://shopify/Order/10000']; delete history.rates['gid://shopify/Order/10001'] })
const email = 'buyer.name@gmail.com'
const now = new Date('2026-11-10T17:00:00Z')
const line = (netCents, options = {}) => ({ id: 'line', productId: 'product', subscription: false, giftCard: false, quantity: 1, netCents, currency: 'USD', ...options })
const order = (id, createdAt, lines, options = {}) => ({ id, email, createdAt, lines, cancelled: false, test: false, paymentStatus: 'PAID', ...options })
// Eligibility tests use a fixed rate; the real historical schedule is covered separately.
const calculate = orders => estimatePurchaseEntries(email, orders, now, () => 50)

test('all same-cart products and later purchases count, earlier products do not', () => {
  const result = calculate([
    order('later', '2026-10-15', [line(2999)]),
    order('before', '2026-10-01', [line(10000)]),
    order('start', '2026-10-10', [line(2517, { subscription: true }), line(999, { id: 'one-time-pouches' }), line(3000, { id: 'merch' })]),
  ])
  assert.equal(result.entries, (65 + 29) * 50)
  assert.equal(result.eligibleSpend, 95.15)
  assert.equal(result.orderCount, 2)
})

test('a subscription before the campaign qualifies purchases during the campaign only', () => {
  const result = calculate([
    order('old', '2026-08-01', [line(5000, { subscription: true })]),
    order('outside', '2026-09-10', [line(1000)]),
    order('inside', '2026-09-15', [line(1250)]),
    order('future', '2026-11-14', [line(1000)]),
  ])
  assert.equal(result.entries, 600)
  assert.equal(result.subscriberSince, '2026-08-01')
})

test('unpaid, test, cancelled and fully refunded subscriptions cannot establish eligibility', () => {
  for (const options of [{paymentStatus:'PENDING'}, {test:true}, {cancelled:true}, {paymentStatus:'REFUNDED'}]) {
    const result = calculate([order('start', '2026-10-01', [line(2500, {subscription:true})], options), order('later', '2026-10-02', [line(3000)])])
    assert.equal(result.entries, 0)
    assert.equal(result.subscriberSince, null)
  }
})

test('discount/refund-adjusted lines exclude shipping protection, gift cards and refunded quantities', () => {
  const result = calculate([order('start', '2026-10-01', [
    line(2517, {subscription:true}), line(999, {id:'other'}),
    line(599, {id:'protection', productId:SHIPPING_PROTECTION.productId}),
    line(10000, {id:'gift',giftCard:true}), line(1000, {id:'removed',quantity:0}),
  ], {paymentStatus:'PARTIALLY_REFUNDED'})])
  assert.equal(result.entries, 1750)
  assert.equal(result.eligibleSpend, 35.16)
})

test('rounds whole dollars once per order instead of across orders or once per line', () => {
  const result = calculate([order('one','2026-10-01',[line(101, {subscription:true}),line(199,{id:'other'})]),order('two','2026-10-02',[line(199)])])
  assert.equal(result.entries, 200)
})

test('uses only the verified inbox, including Gmail aliases, and never merges non-Gmail users', () => {
  const result = calculate([order('one','2026-10-01',[line(1000,{subscription:true})],{email:'buyername+orders@gmail.com'}),order('foreign','2026-10-02',[line(90000)],{email:'other@gmail.com'})])
  assert.equal(result.entries, 500)
  assert.equal(estimatePurchaseEntries('first.last@company.test',[order('x','2026-10-01',[line(1000,{subscription:true})],{email:'firstlast@company.test'})],now,()=>50).entries,0)
})

test('invalid totals, duplicate orders or lines, and non-USD purchases fail closed', () => {
  const one=order('one','2026-10-01',[line(1000,{subscription:true})])
  for (const orders of [[one,one],[{...one,lines:[...one.lines,...one.lines]}],[{...one,lines:[line(NaN)]}],[{...one,lines:[line(1000,{subscription:true,currency:'CAD'})]}]]) assert.throws(()=>calculate(orders))
})

test('the estimate stays available after the campaign without including post-campaign orders', () => {
  const result=estimatePurchaseEntries(email,[order('one','2026-10-01',[line(1000,{subscription:true})]),order('late','2026-11-13T05:01:00Z',[line(1000)])],new Date('2026-12-01'),()=>50)
  assert.equal(result.entries,500)
})

test('retains original 5 and 10 rates and applies 50 to later purchases, even after the campaign', () => {
  const orders = [
    order('gid://shopify/Order/10000', '2026-09-19T18:16:46Z', [line(4565, {subscription:true})]),
    order('gid://shopify/Order/10001', '2026-10-19T04:16:57Z', [line(5245)]),
    order('new-order', '2026-11-02T22:40:27.161Z', [line(2517)]),
  ]
  const original = estimatePurchaseEntries(email, orders.slice(0,2), now)
  assert.equal(original.entries, 745)
  const result = estimatePurchaseEntries(email, orders, new Date('2026-12-01'))
  assert.equal(result.entries, 1995)
  assert.deepEqual(result.rateBreakdown, [
    {entriesPerDollar:5, entries:225, orderCount:1},
    {entriesPerDollar:10, entries:520, orderCount:1},
    {entriesPerDollar:50, entries:1250, orderCount:1},
  ])
})

test('an unknown historical rate cannot silently receive today’s 50 rate', () => {
  assert.throws(() => estimatePurchaseEntries(email, [order('unknown-old', '2026-10-01', [line(1000,{subscription:true})])], now), /Historical purchase rate/)
})
