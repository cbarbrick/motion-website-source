// Read-only catalog audit. Does not create carts, orders, or modify Shopify.
// node --env-file=.env.local --import ./tests/register.mjs scripts/verify-merch-preorders.mjs
import { writeFileSync } from 'node:fs'
import { MERCH_PREORDERS, isHiddenMerchPreorder } from '../lib/merch-preorders.ts'
import { hasConfirmedPreorderPrice, preorderVariants } from '../lib/merch-preorder-pricing.ts'

const domain = process.env.NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN
if (domain !== 'xj6z14-1c.myshopify.com') throw new Error('Expected the MOTION Shopify store')
const tokenResponse = await fetch(`https://${domain}/admin/oauth/access_token`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ client_id: process.env.SHOPIFY_ADMIN_CLIENT_ID,
    client_secret: process.env.SHOPIFY_ADMIN_CLIENT_SECRET, grant_type: 'client_credentials' }),
  signal: AbortSignal.timeout(30_000),
})
const token = await tokenResponse.json()
if (!tokenResponse.ok || !token.access_token) throw new Error(`Admin authentication failed: ${tokenResponse.status}`)

async function query(path, headers, graphql) {
  const response = await fetch(`https://${domain}/${path}/2026-10/graphql.json`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify({ query: graphql }), signal: AbortSignal.timeout(30_000),
  })
  const body = await response.json()
  if (!response.ok || body.errors?.length) throw new Error(JSON.stringify({ status: response.status, errors: body.errors }))
  return body.data
}

const [admin, storefront] = await Promise.all([
  query('admin/api', { 'X-Shopify-Access-Token': token.access_token }, `{
    shop { name currencyCode }
    products(first: 100, sortKey: CREATED_AT, reverse: true) { nodes {
      id handle title status descriptionHtml productType tags
      images(first: 5) { nodes { url altText } }
      collections(first: 20) { nodes { handle } }
      variants(first: 20) { nodes { id title price sku inventoryPolicy inventoryQuantity selectedOptions { name value } } }
    } }
  }`),
  query('api', process.env.NEXT_PUBLIC_SHOPIFY_STOREFRONT_ACCESS_TOKEN
    ? { 'X-Shopify-Storefront-Access-Token': process.env.NEXT_PUBLIC_SHOPIFY_STOREFRONT_ACCESS_TOKEN } : {}, `{
    collection(handle: "merch") { products(first: 250) { nodes {
      id handle availableForSale
      images(first: 1) { nodes { url } }
      variants(first: 20) { nodes { id availableForSale price { amount currencyCode } selectedOptions { name value } } }
    } } }
  }`),
])
const preorderProducts = admin.products.nodes.filter(product => product.handle.startsWith('preorder-'))
const live = new Map(preorderProducts.map(product => [product.handle, product]))
const publicProducts = new Map((storefront.collection?.products.nodes || []).map(product => [product.handle, product]))
const errors = []
const checks = []
if (admin.shop.currencyCode !== 'USD') errors.push('Store currency must be USD')
for (const product of MERCH_PREORDERS) {
  const confirmed = hasConfirmedPreorderPrice(product)
  const hidden = isHiddenMerchPreorder(product.handle)
  const actual = live.get(product.handle)
  const published = publicProducts.get(product.handle)
  const expected = preorderVariants(product)
  const productErrors = []
  if (!actual) productErrors.push('Missing from Admin')
  else {
    if (actual.status !== (hidden ? 'DRAFT' : 'ACTIVE')) productErrors.push(hidden ? 'Product awaiting approval must remain draft' : 'Not active')
    if (actual.title !== `${product.title} (PREORDER)`) productErrors.push('Title mismatch')
    if (actual.productType !== product.category) productErrors.push('Category mismatch')
    if (!actual.collections.nodes.some(collection => collection.handle === 'merch')) productErrors.push('Missing Swag collection')
    if (!actual.images.nodes.length) productErrors.push('Missing product image')
    if (!actual.descriptionHtml.includes('Estimated to ship about one month after your order.') ||
      !actual.descriptionHtml.includes('Full payment is collected at checkout.')) productErrors.push('Missing preorder terms')
    if (actual.variants.nodes.length !== expected.length) productErrors.push('Variant count mismatch')
    for (const variant of expected) {
      const match = actual.variants.nodes.find(item => item.selectedOptions.some(option => option.name === 'Size' && option.value === variant.size))
      if (!match) { productErrors.push(`Missing size ${variant.size}`); continue }
      if (Number(match.price) !== Number(variant.amount)) productErrors.push(`Price mismatch for ${variant.size}`)
      if (match.inventoryPolicy !== 'CONTINUE') productErrors.push(`Selling when out of stock disabled for ${variant.size}`)
    }
  }
  if (hidden) {
    if (published) productErrors.push('Product awaiting approval is visible in public Swag collection')
  } else if (!published) productErrors.push('Not visible in public Swag collection')
  else {
    if (!published.availableForSale) productErrors.push('Unavailable on storefront')
    if (published.variants.nodes.length !== expected.length) productErrors.push('Public variant count mismatch')
    for (const variant of published.variants.nodes) {
      if (!variant.availableForSale) productErrors.push(`Variant ${variant.id} unavailable`)
      if (variant.price.currencyCode !== 'USD') productErrors.push('Public currency mismatch')
      const size = variant.selectedOptions.find(option => option.name === 'Size')?.value
      const expectedVariant = expected.find(item => item.size === size)
      if (!expectedVariant || Number(variant.price.amount) !== Number(expectedVariant.amount)) {
        productErrors.push(`Public price mismatch for ${size}`)
      }
    }
  }
  checks.push({ handle: product.handle, id: actual?.id, status: actual?.status, confirmed, variantCount: actual?.variants.nodes.length || 0,
    imageUrl: actual?.images.nodes[0]?.url, availableForSale: published?.availableForSale || false, errors: productErrors })
  errors.push(...productErrors.map(error => `${product.handle}: ${error}`))
}
const report = { checkedAt: new Date().toISOString(), store: domain, expectedProducts: MERCH_PREORDERS.length,
  adminProducts: preorderProducts.length, verifiedProducts: checks.filter(check => !check.errors.length).length,
  activeProducts: checks.filter(check => check.status === 'ACTIVE').length,
  draftProducts: checks.filter(check => check.status === 'DRAFT').length,
  variants: checks.reduce((total, check) => total + check.variantCount, 0), errors, products: checks }
writeFileSync(new URL('../shopify/preorders/activation-audit.json', import.meta.url), JSON.stringify(report, null, 2) + '\n')
console.log(JSON.stringify({ ...report, products: undefined }, null, 2))
if (errors.length) process.exitCode = 1
