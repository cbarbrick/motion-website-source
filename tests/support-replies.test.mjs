import assert from 'node:assert/strict'
import test from 'node:test'
import { findSupportTopic, SUPPORT_REPLIES } from '../lib/support-replies.ts'

test('tracking and entry questions select their preset flow across casing and punctuation', () => {
  for (const text of ['tracking', 'TRACKING!', 'Where’s my order?', 'order-status', 'Where is my shipment?', 'delivery', 'track my package']) {
    assert.equal(findSupportTopic(text), 'tracking', text)
  }
  for (const text of ['entries', 'ENTRY', 'Urus giveaway', 'What are my odds?', 'chance of winning', 'chances to win', 'How many entries do I have?']) {
    assert.equal(findSupportTopic(text), 'entries', text)
  }
})

test('human requests take priority over order and giveaway keywords', () => {
  for (const text of ['human', 'customer support', 'coustomer support', 'customer-service', 'Contact the team', 'I need a human about my entries', 'Talk to a person about tracking', 'I need an agent for my order', 'speak to someone', 'Email support', 'I need a human about a charge for my entries']) {
    assert.equal(findSupportTopic(text), 'contact', text)
  }
})

test('common entry and tracking typos still reach the right tool', () => {
  for (const text of ['entires', 'my enteries', 'entrys', 'my entiries for the urus', 'percentage', 'percent', 'how much do I have in entries', 'what are my chances?']) {
    assert.equal(findSupportTopic(text), 'entries', text)
  }
  for (const text of ['trakcing', 'traking my order', 'trackign']) assert.equal(findSupportTopic(text), 'tracking', text)
})

test('order cancellations, refunds and ambiguous unsubscribe requests go to a person', () => {
  for (const text of ['cancel my order', 'unsubscribe', 'unsubscribe from emails', 'refund', 'returns', 'request an exchange', 'my item is damaged', 'wrong item', 'missing items from my order', 'change my address', 'update my email', 'live chat', 'customer care', 'email', 'refund my subscription', 'cancel my order and my subscription']) {
    assert.equal(findSupportTopic(text), 'contact', text)
  }
  assert.match(SUPPORT_REPLIES.tracking, /Sign in with the email you used at checkout/)
  assert.match(SUPPORT_REPLIES.payments, /Sign in with the email you used at checkout/)
})

test('subscription requests reach verified self-service without claiming cancellation', () => {
  for (const text of ['cancel my subscription', 'cancel-subscription', 'subscriptions', 'pause my subscription', 'stop my renewal', 'skip my next delivery', 'reschedule my next box', 'manage my subcription', 'unsubscribe from my subscription']) {
    assert.equal(findSupportTopic(text), 'subscriptions', text)
  }
  for (const text of ['contact someone to cancel my subscription', 'I need a human about my subscription']) {
    assert.equal(findSupportTopic(text), 'contact', text)
  }
  assert.match(SUPPORT_REPLIES.subscriptions, /Verify your checkout email/)
  assert.match(SUPPORT_REPLIES.subscriptions, /Nothing is cancelled in this chat/)
})

test('entry costs and purchase amounts use actual Shopify order records', () => {
  for (const text of ['entry costs', 'entries amounts', 'How much did I pay?', 'what have I spent on entries', 'receipt', 'billing', 'order amount', 'cost of my entries', 'check my charges']) {
    assert.equal(findSupportTopic(text), 'payments', text)
  }
  assert.match(SUPPORT_REPLIES.payments, /free or bonus entries/)
  assert.match(SUPPORT_REPLIES.payments, /does not tell us how much you spent/)
})

test('unmatched questions stay in guided help instead of inventing answers or sending messages', () => {
  for (const text of ['', '   ', 'Hi', 'Do you sell hats?', 'chance encounter', 'entryway', 'disorder', 'personality', 'steam', '20 percent off', 'How much caffeine is in a pouch?']) {
    assert.equal(findSupportTopic(text), null, text)
  }
})

test('entry reply explains the scope and timing of estimated odds', () => {
  assert.match(SUPPORT_REPLIES.entries, /estimated chance of winning/)
  assert.match(SUPPORT_REPLIES.entries, /currently recorded in this ViralSweep giveaway/)
  assert.match(SUPPORT_REPLIES.entries, /final odds can change/)
})
