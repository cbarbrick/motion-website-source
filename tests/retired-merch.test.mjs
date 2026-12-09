import test from 'node:test'
import assert from 'node:assert/strict'
import { RETIRED_MERCH_HANDLES } from '../lib/retired-merch.ts'

process.env.NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN = 'test-shop.myshopify.com'
const { getProduct, getCollectionProducts } = await import('../lib/shopify.ts')

test('retired direct product links fail closed without requesting stale Shopify data', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('A retired product must not reach Shopify')
  })
  for (const handle of RETIRED_MERCH_HANDLES) assert.equal(await getProduct(handle), null)
  assert.equal(fetch.mock.callCount(), 0)
})

test('cached collection results exclude retired items while keeping new preorders and other products', async (t) => {
  const current = [{ handle: 'preorder-white-shield-tee' }, { handle: 'performance-pouches' }]
  t.mock.method(globalThis, 'fetch', async () => Response.json({
    data: { collection: { products: { nodes: [
      ...RETIRED_MERCH_HANDLES.map(handle => ({ handle })), ...current,
    ] } } },
  }))
  assert.deepEqual(await getCollectionProducts('merch', 100), current)
})

test('other product details remain available', async (t) => {
  const product = { handle: 'preorder-white-shield-tee', title: 'Shield tee' }
  t.mock.method(globalThis, 'fetch', async () => Response.json({ data: { product } }))
  assert.deepEqual(await getProduct(product.handle), product)
})
