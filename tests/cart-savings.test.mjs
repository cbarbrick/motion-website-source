import test from 'node:test'
import assert from 'node:assert/strict'
import { cartPouchSavings, cartSavings, checkoutSavingsUpdates, CHECKOUT_SAVINGS_ATTRIBUTE, CHECKOUT_MERCH_OFFER_ATTRIBUTE, CHECKOUT_OFFER_SAVINGS_ATTRIBUTE, cartPriceSignature, cartAppliedOffers } from '../lib/cart-savings.ts'
import { SHIPPING_PROTECTION } from '../lib/shipping-protection.ts'
import { POUCH_SINGLE_VARIANTS } from '../lib/black-friday-offer.ts'

const money = (amount, currencyCode = 'USD') => ({ amount: String(amount), currencyCode })
const line = (quantity, total, subscription = true, id = POUCH_SINGLE_VARIANTS[0]) => ({
  id: `${id}-${subscription}`, quantity, merchandise: { id, price: money(14.99), product: { handle: 'motion-limitless-pouches' } },
  cost: { subtotalAmount: money(quantity * 7.79), totalAmount: money(total) },
  discountAllocations: [], sellingPlanAllocation: subscription ? { sellingPlan: { id: 'plan' } } : null,
})

const merch = (total = 8) => ({ ...line(1, total, false, 'sticker'), merchandise: {
  id: 'sticker', price: money(8), product: { handle: 'sticker', collections: { nodes: [{ handle: 'stickers' }] } },
} })
test('full savings include the approved merch sale without email and combine with first-box savings', () => {
  const onlyMerch = cartSavings(cart(merch()))
  assert.equal(onlyMerch.savingsCents, 800)
  const mixed = cartSavings(cart(line(4, 25), line(4, 25, true, POUCH_SINGLE_VARIANTS[1]), line(2, 12.5, true, POUCH_SINGLE_VARIANTS[2]), merch()))
  assert.equal(mixed.regularCents, 14090)
  assert.equal(mixed.chargedCents, 7050)
  assert.equal(mixed.savingsCents, 7040)
  assert.deepEqual(mixed.lines.map(item => item.savingsCents), [2496, 2496, 1248, 800])
})
test('uses actual charges after price changes, quantity changes and extra coupons', () => {
  assert.equal(cartSavings(cart(line(10, 77.9))).savingsCents, 4700)
  assert.equal(cartSavings(cart(line(5, 32.5))).savingsCents, 3245)
  assert.equal(cartSavings(cart(line(10, 81.2, false))).savingsCents, 4370)
  assert.equal(cartSavings(cart(merch(7))).savingsCents, 900)
})
test('full savings exclude gift cards and protection, and never extrapolate missing prices', () => {
  const gift = { ...merch(), merchandise: { ...merch().merchandise, product: { isGiftCard: true } } }
  const protection = { ...merch(), merchandise: { ...merch().merchandise, id: SHIPPING_PROTECTION.variantId } }
  assert.equal(cartSavings(cart(line(10, 62.5), gift, protection)).savingsCents, 6240)
  for (const item of [{ ...merch(), cost: {} }, { ...merch(), quantity: 0 }, merch(-1), merch('NaN')])
    assert.equal(cartSavings(cart(item)), null)
  assert.equal(cartSavings({ ...cart(merch()), promotionError: 'Refresh' }), null)
  assert.equal(cartSavings(cart(line(10, 140))), null)
})
test('checkout recap is one whole-cart snapshot, preserves other properties and clears on return', () => {
  const first = { ...line(10, 62.5), attributes: [{ key: '_motion_experiment', value: 'unchanged' }] }
  const second = { ...merch(), attributes: [{ key: 'Order type', value: 'Preorder' }] }
  const original = cart(first, second)
  const updates = checkoutSavingsUpdates(original)
  assert.equal(updates.length, 2)
  assert.deepEqual(updates[1].attributes, [...second.attributes, { key: CHECKOUT_MERCH_OFFER_ATTRIBUTE, value: '50% off merch applied. Saved $8.00.' }])
  assert.deepEqual(updates[0].attributes[0], first.attributes[0])
  assert.equal(updates[0].attributes[1].key, CHECKOUT_SAVINGS_ATTRIBUTE)
  assert.match(updates[0].attributes[1].value, /^\$70\.40 \(\$140\.90 regular, \$70\.50 in cart\)/)
  assert.match(updates[0].attributes[1].value, /Checkout changes may change savings/)
  assert.equal(first.attributes.length, 1)
  const prepared = cart({ ...first, attributes: updates[0].attributes }, { ...second, attributes: updates[1].attributes })
  assert.deepEqual(checkoutSavingsUpdates(prepared), [])
  assert.deepEqual(checkoutSavingsUpdates(prepared, false), [{ id: first.id, attributes: first.attributes }, { id: second.id, attributes: second.attributes }])
  const changed = cart({ ...first, quantity: 5, cost: { subtotalAmount: money(38.95), totalAmount: money(32.5) }, attributes: updates[0].attributes }, second)
  assert.match(checkoutSavingsUpdates(changed)[0].attributes[1].value, /^\$40\.45 /)
  assert.deepEqual(checkoutSavingsUpdates({ ...prepared, promotionError: 'Refresh' }), [{ id: first.id, attributes: first.attributes }, { id: second.id, attributes: second.attributes }])
})
test('applied badges follow actual discounts without email and support all three offers in mixed carts', () => {
  const sub = { ...line(10, 62.5), discountAllocations: [{ title: '50% off first subscription box applied (10+ cans)', discountedAmount: money(15.4) }] }
  const once = { ...line(5, 42.25, false), discountAllocations: [{ title: '35% off one-time pouches applied (5+ cans)', discountedAmount: money(32.7) }] }
  const mixed = cart(sub, once, merch())
  assert.deepEqual(cartAppliedOffers(mixed), ['50% off first subscription box applied · Saved $62.40', '35% off one-time pouches applied · Saved $22.70', '50% off merch applied · Saved $8.00'])
  assert.deepEqual(cartAppliedOffers({ ...mixed, offerEmailProvided: false }), cartAppliedOffers(mixed))
  assert.deepEqual(cartAppliedOffers({ ...mixed, offerEmailProvided: true }), cartAppliedOffers(mixed))
  assert.deepEqual(cartAppliedOffers(cart(line(10, 77.9))), [])
  assert.deepEqual(cartAppliedOffers({ ...mixed, promotionError: 'Refresh' }), [])
  assert.deepEqual(cartAppliedOffers(cart({ ...merch(), merchandise: { ...merch().merchandise, product: { isGiftCard: true } } })), [])
  assert.deepEqual(cartAppliedOffers(cart(merch(20))), [])
})
test('offer dollar totals sum split flavors once and checkout shows each item share of the full saving', () => {
  const items = [line(4, 25), line(4, 25, true, POUCH_SINGLE_VARIANTS[1]), line(2, 12.5, true, POUCH_SINGLE_VARIANTS[2])].map(item => ({
    ...item, discountAllocations: [{ title: '50% off first subscription box applied (10+ cans)', discountedAmount: money(item.quantity * 1.54) }],
  }))
  const original = cart(...items)
  assert.deepEqual(cartAppliedOffers(original), ['50% off first subscription box applied · Saved $62.40'])
  const updates = checkoutSavingsUpdates(original)
  assert.deepEqual(updates.map(update => update.attributes.find(a => a.key === CHECKOUT_OFFER_SAVINGS_ATTRIBUTE)?.value),
    ['50% off first subscription box applied. Saved $24.96.', '50% off first subscription box applied. Saved $24.96.', '50% off first subscription box applied. Saved $12.48.'])
  const prepared = { ...original, lines: { nodes: items.map((item, i) => ({ ...item, attributes: updates[i].attributes })) } }
  assert.deepEqual(checkoutSavingsUpdates(prepared), [])
  assert.ok(checkoutSavingsUpdates(prepared, false).every(update => update.attributes.length === 0))
  const repriced = { ...prepared, lines: { nodes: prepared.lines.nodes.map(item => ({ ...item, discountAllocations: [], cost: { ...item.cost, totalAmount: money(item.quantity * 7.79) } })) } }
  assert.deepEqual(cartAppliedOffers(repriced), [])
  assert.ok(checkoutSavingsUpdates(repriced).every(update => !update.attributes.some(a => a.key === CHECKOUT_OFFER_SAVINGS_ATTRIBUTE)))
})
test('merch savings include quantities and other price reductions without inventing a fixed dollar amount', () => {
  const two = { ...merch(16), quantity: 2 }
  assert.deepEqual(cartAppliedOffers(cart(two)), ['50% off merch applied · Saved $16.00'])
  assert.match(checkoutSavingsUpdates(cart(two))[0].attributes.find(a => a.key === CHECKOUT_MERCH_OFFER_ATTRIBUTE).value, /Saved \$16\.00/)
  assert.deepEqual(cartAppliedOffers(cart(merch(7))), ['50% off merch applied · Saved $9.00'])
})
test('checkout review detects changed charges and renewals but ignores recap-only changes', () => {
  const original = cart(line(10, 62.5))
  const prepared = cart({ ...original.lines.nodes[0], attributes: [{ key: CHECKOUT_SAVINGS_ATTRIBUTE, value: 'recap' }] })
  assert.equal(cartPriceSignature(original), cartPriceSignature(prepared))
  assert.notEqual(cartPriceSignature(original), cartPriceSignature(cart(line(10, 77.9))))
  const renewed = structuredClone(original)
  renewed.lines.nodes[0].sellingPlanAllocation.priceAdjustments = [{ price: money(9.99) }]
  assert.notEqual(cartPriceSignature(original), cartPriceSignature(renewed))
})
const cart = (...lines) => ({ cost: { totalAmount: money(0) }, lines: { nodes: lines } })

test('10-can mixed-flavor first box includes plan savings, not only the $15.40 code', () => {
  assert.deepEqual(cartPouchSavings(cart(line(4, 25), line(4, 25, true, POUCH_SINGLE_VARIANTS[1]), line(2, 12.5, true, POUCH_SINGLE_VARIANTS[2]))),
    { regularCents: 12490, chargedCents: 6250, savingsCents: 6240 })
})
test('removed or ineligible code reflects the actual $77.90 charge', () => {
  assert.equal(cartPouchSavings(cart(line(10, 77.9))).savingsCents, 4700)
})
test('uses the box tier after quantity changes and excludes unrelated merchandise', () => {
  const merch = { ...line(1, 55, false, 'hoodie'), merchandise: { id: 'hoodie', product: { handle: 'hoodie' } } }
  assert.deepEqual(cartPouchSavings(cart(line(5, 32.5), merch)), { regularCents: 6495, chargedCents: 3250, savingsCents: 3245 })
  assert.equal(cartPouchSavings(cart(line(20, 120))).savingsCents, 11980)
})
test('one-time and subscription boxes use their own regular quantity tiers', () => {
  assert.deepEqual(cartPouchSavings(cart(line(5, 32.5), line(5, 42.25, false))),
    { regularCents: 12990, chargedCents: 7475, savingsCents: 5515 })
})
test('hides savings rather than assuming eligibility or inventing unsupported prices', () => {
  const missingTotal = line(10, 62.5); delete missingTotal.cost.totalAmount
  const eur = line(10, 62.5); eur.cost.totalAmount.currencyCode = 'EUR'
  for (const value of [cart(), cart(line(10, 124.9)), cart(line(10, 140)), cart(line(1, 10, true, 'prepacked')), cart(missingTotal), cart(eur), cart(line(10, 'invalid')), { ...cart(line(10, 62.5)), promotionError: 'Refresh offers' }]) {
    assert.equal(cartPouchSavings(value), null)
  }
})
