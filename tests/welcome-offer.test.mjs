import assert from 'node:assert/strict'
import test from 'node:test'
import { canAutoShowWelcomeOffer, getShopGoal, SHOP_GOALS, shopGoalHref } from '../lib/welcome-offer.ts'

test('each offer choice preserves its goal in the box-builder destination', () => {
  for (const goal of SHOP_GOALS) {
    const url = new URL(shopGoalHref(goal.id), 'https://example.test')
    assert.equal(url.pathname, '/shop')
    assert.equal(url.hash, '#your-motion')
    assert.equal(getShopGoal(url.searchParams.get('goal')), goal)
  }
})

test('unrecognized and repeated goal parameters never select unintended content', () => {
  for (const value of [undefined, '', 'constructor', '__proto__', 'https://evil.test', 'FOCUS', ['focus', 'energy']]) {
    assert.equal(getShopGoal(value), undefined)
  }
})

test('automatic offers are limited to browsing pages', () => {
  for (const path of ['/', '/science', '/athletes', '/capsules', '/swag', '/win']) assert.equal(canAutoShowWelcomeOffer(path), true, path)
  for (const path of ['/shop', '/account', '/account/login', '/entries', '/support', '/faq', '/privacy-policy', '/win/rules', '/partners', '/partners-hq', '/checkout', '/swag/hoodie']) {
    assert.equal(canAutoShowWelcomeOffer(path), false, path)
  }
})
