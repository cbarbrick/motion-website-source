import { pageMetadata } from '@/lib/site';
import type { Metadata } from 'next'
import MerchImage from '@/components/MerchImage'
import MerchComparePrice from '@/components/MerchComparePrice'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getProduct, getMerchProducts } from '@/lib/shopify'
import type { CollectionProduct } from '@/lib/types'
import { parseSwagDescription, relatedSwag, swagBrandedName, swagCategoryKey, swagCategoryLabel, swagDisplayImage, swagGalleryImages, swagPriceLabel } from '@/lib/swag'
import MerchBuyBox from '@/components/MerchBuyBox'
import MerchGallery from '@/components/MerchGallery'
import MerchStatusBadge from '@/components/MerchStatusBadge'
import KlaviyoViewedProduct from '@/components/KlaviyoViewedProduct'
import { getMerchPreorder, isHiddenMerchPreorder } from '@/lib/merch-preorders'
import { MerchPreorderPage } from '@/components/MerchPreorders'
import { MerchBackLink } from '@/components/MerchNavigation'
import { MerchEntryBadge, MerchEntryProvider } from '@/components/MerchEntries'

export async function generateMetadata({ params }: { params: Promise<{ handle: string }> }): Promise<Metadata> {
  const { handle } = await params
  if (isHiddenMerchPreorder(handle)) notFound()
  const preorder = getMerchPreorder(handle)
  if (preorder) return pageMetadata(`/swag/${handle}`, {
    title: `${preorder.title} | Preorder`,
    description: `${preorder.title}. View preorder pricing, sizes, shipping information, and product details.`,
    openGraph: { images: [preorder.images[0].url] },
  })
  const product = await getProduct(handle)
  if (!product) return { title: 'Swag | MOTION' }
  const image = swagDisplayImage(handle, product.images.nodes[0])
  return pageMetadata(`/swag/${handle}`, {
    title: `${swagBrandedName(product.title)} | MOTION Swag`,
    description: `${swagBrandedName(product.title)}. View pricing, sizes, and product details.`,
    openGraph: { images: image ? [image.url] : [] },
  })
}

const CheckIcon = (
  <svg className="merch-spec-ico" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M20 6 9 17l-5-5" /></svg>
)

function RelatedCard({ p }: { p: CollectionProduct }) {
  const image = swagDisplayImage(p.handle, p.featuredImage)
  return (
    <Link href={`/swag/${p.handle}`} className="swag-card">
      <div className="swag-card-img">
        {image ? (
          <MerchImage image={image} alt={image.altText ?? p.title}
            sizes="(max-width: 760px) 50vw, (max-width: 1100px) 33vw, 25vw" />
        ) : (
          <div className="swag-card-noimg" aria-hidden />
        )}
        <MerchStatusBadge handle={p.handle} availableForSale={p.availableForSale} onImage />
      </div>
      <div className="swag-card-body">
        <h3>{swagBrandedName(p.title)}</h3>
        <span className="swag-card-price"><MerchComparePrice price={p.priceRange.minVariantPrice} maxPrice={p.priceRange.maxVariantPrice} isGiftCard={p.isGiftCard} />{swagPriceLabel(p)}</span>
        <MerchEntryBadge price={p.priceRange.minVariantPrice} maxPrice={p.priceRange.maxVariantPrice} isGiftCard={p.isGiftCard} />
      </div>
    </Link>
  )
}

export default async function SwagProductPage({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params
  if (isHiddenMerchPreorder(handle)) notFound()
  const preorder = getMerchPreorder(handle)
  if (preorder) return <MerchPreorderPage product={preorder} />
  const [product, collection] = await Promise.all([
    getProduct(handle),
    getMerchProducts(),
  ])
  if (!product) notFound()

  const images = product.images.nodes
  const hero = swagDisplayImage(handle, images[0])
  const galleryImages = swagGalleryImages(handle, images)
  const price = product.variants.nodes[0]?.price

  const { specs } = parseSwagDescription(product.description)

  const related = relatedSwag(collection, handle, 4)
  const catKey = swagCategoryKey(collection.find((p) => p.handle === handle) ?? { title: product.title })

  return (
    <MerchEntryProvider>
      <section className="merch-detail">
        <div className="wrap">
          <MerchBackLink href="/swag" className="merch-back">All swag</MerchBackLink>

          <div className="merch-detail-grid">
            <MerchGallery key={handle} images={galleryImages} title={swagBrandedName(product.title)} />

            <div className="merch-detail-info">
              <MerchStatusBadge handle={product.handle} availableForSale={product.variants.nodes.some(variant => variant.availableForSale)} />
              <h1>{swagBrandedName(product.title)}</h1>
              <MerchBuyBox product={product} isGiftCard={collection.find(p => p.handle === handle)?.isGiftCard} />

              <ul className="merch-trust-row">
                <li>Free shipping over $50</li>
                {catKey !== 'stickers' && <li>Ships in 1&ndash;2 days</li>}
                <li>Secure checkout</li>
              </ul>

              {specs.length > 0 && (
                <div className="merch-specs">
                  <h2>Product details</h2>
                  <ul>
                    {specs.map((s, i) => (
                      <li key={i}>{CheckIcon}<span>{s}</span></li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="merch-specs merch-shipnote">
                <h2>Shipping &amp; returns</h2>
                <ul>
                  <li>{CheckIcon}<span>{catKey === 'stickers' ? 'Shipping options shown at checkout.' : <>Printed &amp; shipped in 1&ndash;2 business days.</>}</span></li>
                  <li>{CheckIcon}<span>Free U.S. shipping on orders over $50.</span></li>
                  <li>{CheckIcon}<span>Wrong size or a defect? We&rsquo;ll make it right. Reach us on the <Link href="/faq">FAQ &amp; Contact</Link> page.</span></li>
                </ul>
              </div>
            </div>
          </div>

          {related.length > 0 && (
            <div className="merch-related">
              <div className="merch-related-head">
                <h2>Pairs well with your {swagCategoryLabel(catKey)}</h2>
              </div>
              <div className="swag-grid">
                {related.map((p) => <RelatedCard key={p.id} p={p} />)}
              </div>
            </div>
          )}
        </div>

        <KlaviyoViewedProduct
          name={product.title}
          id={product.id}
          price={price ? parseFloat(price.amount) : 0}
          url={`/swag/${product.handle}`}
          image={hero?.url}
        />
      </section>
    </MerchEntryProvider>
  )
}
