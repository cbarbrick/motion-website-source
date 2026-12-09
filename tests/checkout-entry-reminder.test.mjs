import test from 'node:test'
import assert from 'node:assert/strict'
import { checkoutEntryReminder } from '../lib/checkout-entry-reminder.ts'
import { SHIPPING_PROTECTION } from '../lib/shipping-protection.ts'

const pouch = process.env.NEXT_PUBLIC_SHOPIFY_PRODUCT_HANDLE ?? 'motion-limitless-pouches'
const line = (handle, subscription = false) => ({ quantity: 1, merchandise: { id: handle, product: { handle } }, sellingPlanAllocation: subscription ? { sellingPlan: { id: 'subscription' } } : null })
const cart = (...lines) => ({ lines: { nodes: lines } })

test('merch and sticker-only carts get the subscription reminder, including with protection', () => {
  const input = cart(line('hoodie'), line('motion-mafia-sticker-pack'), line(SHIPPING_PROTECTION.handle))
  const before = structuredClone(input)
  assert.equal(checkoutEntryReminder(input, ['hoodie']), 'merch-only')
  assert.deepEqual(input, before, 'Checking eligibility must not change cart items')
})

test('known preorders and stickers can be recognized before optional catalog loading', () => {
  assert.equal(checkoutEntryReminder(cart(line('preorder-washed-charcoal-zip-hoodie')), []), 'merch-only')
  assert.equal(checkoutEntryReminder(cart(line('motion-sticker-pack')), []), 'merch-only')
})

test('all one-time flavors get the subscription reminder, also in a mixed merch cart', () => {
  assert.equal(checkoutEntryReminder(cart(line(pouch), line(pouch), line(SHIPPING_PROTECTION.handle)), []), 'one-time-pouches')
  assert.equal(checkoutEntryReminder(cart(line(pouch), line('hat')), ['hat']), 'one-time-pouches')
})

test('a subscription in the cart suppresses missing-subscription reminders', () => {
  assert.equal(checkoutEntryReminder(cart(line(pouch, true), line(pouch), line('hat')), ['hat']), null)
  assert.equal(checkoutEntryReminder(cart(line(pouch, true)), []), null)
})

test('empty, service-only, unknown products and capsules do not get incorrect eligibility claims', () => {
  for (const input of [cart(), cart(line(SHIPPING_PROTECTION.handle)), cart(line('gift-card')), cart(line('motion-limitless-capsules-150ct')), cart(line(pouch), line('unknown')), cart(line('unknown'), line('hat'))]) {
    assert.equal(checkoutEntryReminder(input, ['hat']), null)
  }
})

test('removing the subscription reveals the appropriate reminder', () => {
  const input = cart(line('hat'), line(pouch, true))
  assert.equal(checkoutEntryReminder(input, ['hat']), null)
  input.lines.nodes.pop()
  assert.equal(checkoutEntryReminder(input, ['hat']), 'merch-only')
  input.lines.nodes.push(line(pouch))
  assert.equal(checkoutEntryReminder(input, ['hat']), 'one-time-pouches')
})
