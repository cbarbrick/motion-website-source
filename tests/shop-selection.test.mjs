import test from 'node:test';
import assert from 'node:assert/strict';
import { parseShopSelection, resizeShopBox, validSavedShopSelection } from '../lib/shop-selection.ts';
import { campaignQuery, withCampaignQuery } from '../lib/campaign-attribution.ts';

test('all four ad destinations select exactly the requested independent mode', () => {
  for (const flavor of ['Mint', 'Mango']) for (const purchase of ['one-time', 'subscription']) {
    assert.deepEqual(parseShopSelection({ flavor, purchase, pack: '5' }), {
      initialFlavor: flavor, initialPlan: purchase === 'one-time' ? 'once' : 'sub', initialPack: 5,
    });
  }
  assert.equal(parseShopSelection({ customer: 'existing', flavor: 'Mango' }).initialPlan, 'once');
  assert.equal(parseShopSelection({ flavor: 'Blue Raspberry', purchase: 'one-time' }).initialFlavor, 'Blue Raspberry');
});

test('invalid and repeated query values cannot select a plan or arbitrary Shopify ID', () => {
  for (const params of [{ flavor: 'unknown' }, { purchase: 'gid://shopify/SellingPlan/123' }, { pack: '99999' },
    { pack: '-5' }, { pack: '5.0' }, { purchase: ['one-time', 'subscription'] }, { flavor: ['Mint', 'Mango'] },
    { pack: ['5', '20'] }, { pack: '1', purchase: 'subscription' }]) {
    const parsed = parseShopSelection(params);
    assert.ok(parsed.initialSelectionError);
    assert.equal(parsed.initialPlan, 'once');
  }
  assert.equal(parseShopSelection({ flavor: 'Mango', purchase: 'one-time', variant: '123', sellingPlanId: '456' }).initialPlan, 'once');
});

test('resizing preserves a single flavor or the chosen mix, never adds an unchosen flavor', () => {
  for (const count of [1, 3, 5, 10, 20]) {
    assert.deepEqual(resizeShopBox({ 'Blue Raspberry': 0, Mint: 0, Mango: 5 }, count), { 'Blue Raspberry': 0, Mint: 0, Mango: count });
    const mixed = resizeShopBox({ 'Blue Raspberry': 0, Mint: 2, Mango: 3 }, count);
    assert.equal(mixed['Blue Raspberry'], 0);
    assert.equal(mixed.Mint + mixed.Mango, count);
  }
  assert.deepEqual(resizeShopBox({ 'Blue Raspberry': 0, Mint: 0, Mango: 0 }, 5), { 'Blue Raspberry': 0, Mint: 0, Mango: 0 });
});

test('history restoration allows subscriptions while preserving pack and quantity restrictions', () => {
  const saved = { pack: 5, plan: 'sub', flavor: 'Mango', box: { 'Blue Raspberry': 0, Mint: 0, Mango: 5 } };
  assert.equal(validSavedShopSelection(saved), true);
  assert.equal(validSavedShopSelection({ ...saved, pack: 1 }), false);
  assert.equal(validSavedShopSelection({ ...saved, box: { ...saved.box, Mango: -1 } }), false);
});

test('internal attribution preserves purchase controls and never leaks to external links', () => {
  const origin = 'https://www.motionpouches.com';
  const query = campaignQuery('?utm_source=facebook&utm_content=mango&fbclid=abc123&purchase=one-time&customer=existing');
  assert.equal(query, 'utm_source=facebook&utm_content=mango&fbclid=abc123');
  assert.equal(withCampaignQuery('/shop?flavor=Mango&purchase=one-time#buy', origin, query), '/shop?flavor=Mango&purchase=one-time&utm_source=facebook&utm_content=mango&fbclid=abc123#buy');
  assert.equal(withCampaignQuery('https://example.com/', origin, query), 'https://example.com/');
});


test('existing-customer links allow either purchase option without a history gate', () => {
  for (const customer of ['existing', 'new', undefined]) {
    for (const purchase of ['subscription', 'one-time']) {
      const parsed = parseShopSelection({ customer, purchase, pack: '5' });
      assert.equal(parsed.initialPlan, purchase === 'subscription' ? 'sub' : 'once');
      assert.equal(parsed.initialSelectionError, undefined);
    }
  }
});
