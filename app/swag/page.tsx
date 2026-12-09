import { pageMetadata } from '@/lib/site';
import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import MerchImage from '@/components/MerchImage'
import MerchComparePrice from '@/components/MerchComparePrice'
import MerchSaleHero from '@/components/MerchSaleHero'
import MerchStatusBadge from '@/components/MerchStatusBadge'
import Link from 'next/link'
import { getMerchProducts } from '@/lib/shopify'
import type { CollectionProduct } from '@/lib/types'
import { swagBrandedName, swagCategoryKey, swagDisplayImage } from '@/lib/swag'
import MerchPreorders from '@/components/MerchPreorders'
import { getMerchPreorder } from '@/lib/merch-preorders'
import { MerchProductLink, MerchScrollRestoration } from '@/components/MerchNavigation'
import { MerchEntryBadge, MerchEntryProvider } from '@/components/MerchEntries'

export const metadata: Metadata = pageMetadata('/swag', {
  title: '50% Off Christmas Merch Sale | MOTION',
  description: 'Shop the MOTION Christmas merch sale: 50% off apparel, hats, bags and sticker packs.',
})

// Combine the original sticker collection with merch, then group by product type/title.

// Category icons (inline SVG — no emoji per brand rule).
const IconDrinkware = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M7 8h10l-1 12H8L7 8z" /><path d="M9 8V5h6v3" /><path d="M7.5 13h9" /></svg>
)
const IconAccessories = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M20.6 13.4 12 22l-8-8 8.6-8.6a2 2 0 0 1 1.4-.6H20a2 2 0 0 1 2 2v6a2 2 0 0 1-.6 1.4z" /><circle cx="16.5" cy="7.5" r="1.2" /></svg>
)

interface Category { key: string; label: string; blurb?: string; icon?: ReactNode; match: string[] }

const CATEGORIES: Category[] = [
  { key: 'stickers', label: 'Stickers', blurb: 'Original MOTION sticker packs', match: ['sticker'] },
  { key: 'apparel', label: 'Apparel', match: ['apparel', 'tee', 't-shirt', 'shirt', 'hoodie', 'crewneck', 'sweatshirt', 'jacket', 'long sleeve', 'top'] },
  { key: 'headwear', label: 'Headwear', match: ['headwear', 'hat', 'cap', 'beanie', 'snapback', 'trucker', 'visor'] },
  { key: 'drinkware', label: 'Drinkware', blurb: 'Bottles, shakers & tumblers', icon: IconDrinkware, match: ['drinkware', 'bottle', 'shaker', 'tumbler', 'mug', 'cup', 'flask'] },
  { key: 'accessories', label: 'Accessories', blurb: 'Stickers, bags & extras', icon: IconAccessories, match: ['accessor', 'sticker', 'bag', 'tote', 'towel', 'sock', 'lanyard', 'keychain', 'patch', 'band', 'pin'] },
]

const money = (m: { amount: string; currencyCode: string }) => {
  const n = parseFloat(m.amount)
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: m.currencyCode, minimumFractionDigits: n % 1 === 0 ? 0 : 2 }).format(n)
  } catch {
    return `$${n.toFixed(2)}`
  }
}

function priceLabel(p: CollectionProduct) {
  const min = p.priceRange.minVariantPrice
  const max = p.priceRange.maxVariantPrice
  return min.amount === max.amount ? money(min) : `From ${money(min)}`
}

function ProductCard({ p }: { p: CollectionProduct }) {
  const image = swagDisplayImage(p.handle, p.featuredImage)
  return (
    <MerchProductLink href={`/swag/${p.handle}`} className="swag-card reveal">
      <div className="swag-card-img">
        {image ? (
          <MerchImage image={image} alt={image.altText ?? p.title}
            sizes="(max-width: 760px) 50vw, (max-width: 1100px) 33vw, (max-width: 1380px) 25vw, 20vw" />
        ) : (
          <div className="swag-card-noimg" aria-hidden />
        )}
        <MerchStatusBadge handle={p.handle} availableForSale={p.availableForSale} onImage />
      </div>
      <div className="swag-card-body">
        <h3>{swagBrandedName(p.title)}</h3>
        <span className="swag-card-price"><MerchComparePrice price={p.priceRange.minVariantPrice} maxPrice={p.priceRange.maxVariantPrice} isGiftCard={p.isGiftCard} />{priceLabel(p)}</span>
        <MerchEntryBadge price={p.priceRange.minVariantPrice} maxPrice={p.priceRange.maxVariantPrice} isGiftCard={p.isGiftCard} />
      </div>
    </MerchProductLink>
  )
}

function CategorySection({ category, products }: { category: Category; products: CollectionProduct[] }) {
  return (
    <section id={`cat-${category.key}`} className="swag-cat">
      <div className="wrap">
        <div className="swag-cat-head reveal">
          {category.icon && <span className="swag-cat-ico">{category.icon}</span>}
          <div>
            <h2>{category.label}</h2>
            {category.blurb && <p>{category.blurb}</p>}
          </div>
        </div>
        <div className="swag-grid">
          {products.map((p) => <ProductCard key={p.id} p={p} />)}
        </div>
      </div>
    </section>
  )
}

export default async function SwagPage() {
  const catalog = await getMerchProducts()
  const products = catalog.filter(product => !getMerchPreorder(product.handle))

  // Bucket products by category, preserving CATEGORIES order; anything unmatched -> "other".
  const buckets: Record<string, CollectionProduct[]> = {}
  for (const p of products) {
    // Title fallback also works with Shopify's public, tokenless catalog.
    const k = swagCategoryKey(p)
    ;(buckets[k] ??= []).push(p)
  }
  const activeCats = CATEGORIES.filter((c) => (buckets[c.key]?.length ?? 0) > 0)
  const regularCats = activeCats.filter((c) => c.key !== 'stickers')
  const stickers = activeCats.find((c) => c.key === 'stickers')
  const other = buckets.other ?? []
  const populated = products.length > 0

  return (
    <MerchEntryProvider>
      <section className="swag-page">
        <MerchScrollRestoration />
        <MerchSaleHero />
        <div id="current-merch">
        {populated ? (
          <>
            {/* CATEGORY SECTIONS */}
            {regularCats.map((c) => <CategorySection key={c.key} category={c} products={buckets[c.key]} />)}

            {other.length > 0 && (
              <section id="cat-other" className="swag-cat">
                <div className="wrap">
                  <div className="swag-cat-head reveal">
                    <div><h2>More MOTION</h2><p>Everything else in the drop</p></div>
                  </div>
                  <div className="swag-grid">
                    {other.map((p) => <ProductCard key={p.id} p={p} />)}
                  </div>
                </div>
              </section>
            )}
          </>
        ) : null}

        <MerchPreorders catalog={catalog} />
        {stickers && <CategorySection category={stickers} products={buckets.stickers} />}
        </div>

        <div className="wrap swag-coming-soon">
          <h2>More MOTION merch<br />dropping soon <span className="swag-coming-soon-mark" aria-hidden="true">{'///'}</span></h2>
        </div>

        {/* TRUST BAR */}
        <section className="swag-trust">
          <div className="wrap swag-trust-in">
            <div className="swag-ti"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M5 8h14l-1.5 11h-11z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></svg> Free shipping over $50</div>
            <div className="swag-ti"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3l8 4v5c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V7z" /></svg> Premium, built to last</div>
            <div className="swag-ti"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M9 12l2 2 4-4" /><circle cx="12" cy="12" r="9" /></svg> Secure checkout</div>
            <div className="swag-ti"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0" /><path d="M12 7v5l3 2" /></svg> Shipping timing on each product page</div>
          </div>
        </section>

        {/* CROSS-SELL BACK TO PRODUCT */}
        <div className="wrap swag-cross">
          <p>Here for the pouches? <Link href="/shop">Shop MOTION Performance Pouches</Link></p>
        </div>
      </section>
    </MerchEntryProvider>
  )
}
