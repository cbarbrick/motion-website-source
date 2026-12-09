import type { CollectionProduct, ShopifyImage } from './types'
import { getMerchPreorder, isHiddenMerchPreorder } from './merch-preorders'

// Shared swag helpers used by the /swag listing and the /swag/[handle] detail page.

// Local front-view visualization; Shopify only supplies the underside photograph.
// Source and generation prompt: docs/merch-image-notes.md.
const TRUCKER_CAP_FRONT: ShopifyImage = {
  url: '/merch-images/motion-trucker-cap-front-mockup.png',
  altText: 'Front-view mockup of the black MOTION trucker cap with white lettering and cyan slashes',
  width: 1254,
  height: 1254,
}

// Replace only the audited gray-background photographs, including gallery views.
// Matching the source filename leaves any future Shopify photographs untouched.
const WHITE_BACKGROUND_IMAGES: Record<string, string> = {
  'cuffed-beanie-black-front-6aa44921c4661.jpg': 'cuffed-beanie',
  'cuffed-beanie-black-front-6aa4659984092.jpg': 'cuffed-beanie-1',
  'all-over-print-unisex-athletic-long-shorts-white-front-6aa44d6b96f8a.jpg': 'all-over-print-unisex-athletic-long-shorts',
  'unisex-quarter-zip-pullover-black-front-and-back-6aa4499d7f4c7.jpg': 'lightweight-quarter-zip-pullover',
}

function whiteBackgroundImage(image: ShopifyImage): ShopifyImage {
  const sourceFile = image.url.split('?')[0].split('/').at(-1) ?? ''
  const replacement = WHITE_BACKGROUND_IMAGES[sourceFile]
  return replacement ? {
    ...image,
    url: `/merch-images/current/${replacement}-white.png`,
    width: 1254,
    height: 1254,
  } : image
}

export function swagDisplayImage(handle: string, fallback: ShopifyImage | null | undefined) {
  const preorderImage = getMerchPreorder(handle)?.images[0]
  if (preorderImage) return preorderImage
  return handle === 'trucker-cap-1' ? TRUCKER_CAP_FRONT : fallback ? whiteBackgroundImage(fallback) : fallback
}

export function swagGalleryImages(handle: string, images: ShopifyImage[]): ShopifyImage[] {
  const cleaned = images.map(whiteBackgroundImage)
  const hero = swagDisplayImage(handle, images[0])
  return hero ? [hero, ...cleaned.filter(image => image.url !== hero.url)] : cleaned
}

export const swagMoney = (m: { amount: string; currencyCode: string }) => {
  const n = parseFloat(m.amount)
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: m.currencyCode, minimumFractionDigits: n % 1 === 0 ? 0 : 2 }).format(n)
  } catch {
    return `$${n.toFixed(2)}`
  }
}

export function swagPriceLabel(p: CollectionProduct) {
  const min = p.priceRange.minVariantPrice
  const max = p.priceRange.maxVariantPrice
  return min.amount === max.amount ? swagMoney(min) : `From ${swagMoney(min)}`
}

// ── Category classification (by Shopify product type, falling back to tags/title) ──
export const SWAG_CATEGORY_MATCH: { key: string; label: string; match: string[] }[] = [
  { key: 'stickers', label: 'stickers', match: ['sticker'] },
  { key: 'apparel',     label: 'apparel',     match: ['apparel', 'tee', 't-shirt', 'shirt', 'hoodie', 'crewneck', 'sweatshirt', 'jacket', 'long sleeve', 'pullover', 'quarter-zip', 'zip', 'shorts', 'muscle', 'top'] },
  { key: 'headwear',    label: 'headwear',    match: ['headwear', 'hat', 'cap', 'beanie', 'snapback', 'trucker', 'visor'] },
  { key: 'drinkware',   label: 'drinkware',   match: ['drinkware', 'bottle', 'shaker', 'tumbler', 'mug', 'cup', 'flask'] },
  { key: 'accessories', label: 'accessories', match: ['accessor', 'sticker', 'bag', 'tote', 'towel', 'sock', 'lanyard', 'keychain', 'patch', 'band', 'pin'] },
]

export function swagCategoryKey(p: { productType?: string; tags?: string[]; title?: string }): string {
  const hay = [p.productType ?? '', p.title ?? '', ...(p.tags ?? [])].join(' ').toLowerCase()
  for (const c of SWAG_CATEGORY_MATCH) if (c.match.some((m) => hay.includes(m))) return c.key
  return 'other'
}

export const swagCategoryLabel = (key: string) =>
  SWAG_CATEGORY_MATCH.find((c) => c.key === key)?.label ?? 'gear'

// Complementary categories for a "complete the fit" pairing, so a beanie surfaces apparel to go
// with it, apparel surfaces headwear + accessories, etc.
const PAIR: Record<string, string[]> = {
  stickers:  ['accessories', 'headwear', 'apparel'],
  apparel:     ['headwear', 'accessories', 'drinkware'],
  headwear:    ['apparel', 'accessories'],
  drinkware:   ['apparel', 'accessories'],
  accessories: ['apparel', 'headwear'],
  other:       ['apparel', 'headwear', 'accessories'],
}

// Rank other products for the recommendations row: complementary categories first (to pair an
// outfit), then same category, then anything else — in-stock ahead of sold-out within each tier.
export function relatedSwag(all: CollectionProduct[], currentHandle: string, limit = 4): CollectionProduct[] {
  const current = all.find((p) => p.handle === currentHandle)
  const curKey = current ? swagCategoryKey(current) : 'other'
  const pairOrder = PAIR[curKey] ?? []
  const score = (p: CollectionProduct) => {
    const k = swagCategoryKey(p)
    const idx = pairOrder.indexOf(k)
    const base = idx >= 0 ? idx : k === curKey ? 50 : 100
    return base + (p.availableForSale ? 0 : 10)
  }
  return all
    .filter((p) => p.handle !== currentHandle && !isHiddenMerchPreorder(p.handle))
    .map((p, i) => ({ p, i, s: score(p) }))
    .sort((a, b) => a.s - b.s || a.i - b.i)
    .map((x) => x.p)
    .slice(0, limit)
}

// ── MOTION-branded display names ──
// Prefix the product's original Shopify title with "MOTION — " across the site, e.g.
// "MOTION — Cuffed Beanie". Display layer only — cart, checkout and order emails still show
// Shopify's real title until the products are renamed in Shopify.
export function swagBrandedName(title: string): string {
  const t = title.trim()
  return /^motion\b/i.test(t) ? t : `MOTION: ${t}`
}

// Parse a Printful/Shopify plain-text description into an intro paragraph + a spec bullet list.
// Printful descriptions are typically "<intro sentence(s)> • spec • spec • …".
export function parseSwagDescription(desc?: string): { intro: string; specs: string[] } {
  if (!desc) return { intro: '', specs: [] }
  const text = desc.replace(/\r/g, '').trim()
  let parts = text.split(/\s*[•●▪‣]\s*/).map((s) => s.trim()).filter(Boolean)
  if (parts.length < 2) parts = text.split(/\n+/).map((s) => s.trim()).filter(Boolean)
  if (parts.length < 2) return { intro: text, specs: [] }
  const [intro, ...specs] = parts
  return { intro, specs }
}
