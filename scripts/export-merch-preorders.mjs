// Usage: node --import ./tests/register.mjs scripts/export-merch-preorders.mjs
// Uses saved Shopify CDN images by default. An HTTPS preview origin can be passed explicitly.
// Creates new products only. Import with overwrite disabled; never reuse an existing merch variant.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { MERCH_PREORDERS, isHiddenMerchPreorder } from '../lib/merch-preorders.ts'
import { hasConfirmedPreorderPrice, preorderPricing, preorderVariants } from '../lib/merch-preorder-pricing.ts'
import { PREORDER_PAYMENT, PREORDER_SHIPPING } from '../lib/merch-preorder-terms.ts'

const origin = process.argv[2] ? new URL(process.argv[2]) : null
if (origin && (origin.protocol !== 'https:' || origin.pathname !== '/' || origin.search || origin.hash)) {
  throw new Error('Supply the public HTTPS preview origin without a path or query.')
}
const media = origin ? null : new Map(JSON.parse(readFileSync(
  new URL('../shopify/preorders/shopify-media.json', import.meta.url), 'utf8',
)).products.map(product => [product.handle, product.url]))
function imageUrl(product) {
  if (origin) return new URL(product.images[0].url, origin).href
  const url = new URL(media.get(product.handle) || 'http://missing.invalid')
  if (url.protocol !== 'https:' || url.hostname !== 'cdn.shopify.com') {
    throw new Error(`Missing Shopify CDN image for ${product.handle}`)
  }
  return url.href
}
const headers = ['Handle', 'Title', 'Body (HTML)', 'Vendor', 'Type', 'Tags', 'Published',
  'Option1 Name', 'Option1 Value', 'Variant SKU', 'Variant Inventory Tracker', 'Variant Inventory Qty',
  'Variant Inventory Policy', 'Variant Fulfillment Service', 'Variant Price', 'Variant Requires Shipping',
  'Variant Taxable', 'Image Src', 'Image Position', 'Image Alt Text', 'Status', 'Collection']
const escapeHtml = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const csvCell = value => `"${String(value ?? '').replaceAll('"', '""')}"`
const rows = []
const pricing = []
for (const product of MERCH_PREORDERS) {
  const confirmed = hasConfirmedPreorderPrice(product)
  const publish = !isHiddenMerchPreorder(product.handle)
  const variants = preorderVariants(product)
  const body = `<p><strong>PREORDER. ${PREORDER_SHIPPING} ${PREORDER_PAYMENT}</strong></p>`
    + `<p>Color: ${escapeHtml(product.color)}.</p>`
    + `<ul>${product.details.map(detail => `<li>${escapeHtml(detail)}</li>`).join('')}</ul>`
    + '<p>Product images are design previews.</p>'
  variants.forEach((variant, index) => {
    const first = index === 0
    rows.push([product.handle, first ? `${product.title} (PREORDER)` : '', first ? body : '',
      first ? 'MOTION' : '', first ? product.category : '', first ? 'preorder, motion-preorder-2026' : '',
      first ? (publish ? 'TRUE' : 'FALSE') : '', 'Size', variant.size,
      `MOTION-${product.handle.replace('preorder-', '').toUpperCase()}-${variant.size.replaceAll(' ', '-').toUpperCase()}`,
      'shopify', '0', 'continue', 'manual', variant.amount, 'TRUE', 'TRUE',
      first ? imageUrl(product) : '', first ? '1' : '', first ? product.title : '',
      first ? (publish ? 'active' : 'draft') : '', first ? 'Swag' : ''])
  })
  const price = preorderPricing(product)
  pricing.push({ handle: product.handle, title: product.title, confirmed, status: publish ? 'active' : 'draft', ...price, variants })
}
const directory = new URL('../shopify/preorders/', import.meta.url)
mkdirSync(directory, { recursive: true })
writeFileSync(new URL('products.csv', directory), [headers, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n')
writeFileSync(new URL('pricing.json', directory), JSON.stringify({ currency: 'USD', shipping: PREORDER_SHIPPING,
  payment: PREORDER_PAYMENT, products: pricing }, null, 2) + '\n')
console.log(`Prepared ${MERCH_PREORDERS.length} new preorder products and ${rows.length} variants. No Shopify changes were made.`)
