import Link from 'next/link'
import { AVAILABLE_MERCH_PREORDERS, type MerchPreorder } from '@/lib/merch-preorders'
import { getProduct } from '@/lib/shopify'
import type { CollectionProduct } from '@/lib/types'
import { swagPriceLabel } from '@/lib/swag'
import { preorderPriceLabel, preorderPricing } from '@/lib/merch-preorder-pricing'
import { PREORDER_PAYMENT, PREORDER_SHIPPING, PREORDER_SIZES } from '@/lib/merch-preorder-terms'
import MerchBuyBox from './MerchBuyBox'
import MerchComparePrice from './MerchComparePrice'
import MerchImage from './MerchImage'
import MerchGallery from './MerchGallery'
import MerchStatusBadge from './MerchStatusBadge'
import SwagNotify from './SwagNotify'
import styles from './MerchPreorders.module.css'
import { MerchBackLink, MerchProductLink } from './MerchNavigation'
import { MerchEntryBadge, MerchEntryEstimate, MerchEntryProvider } from './MerchEntries'

function PreorderCard({ product, catalogProduct }: { product: MerchPreorder; catalogProduct?: CollectionProduct }) {
  const pricing = preorderPricing(product)
  return (
    <MerchProductLink href={`/swag/${product.handle}`} className={`swag-card ${styles.card}`}>
      <div className={styles.visual}>
        <MerchImage image={product.images[0]} alt={product.images[0].altText || product.title}
          sizes="(max-width: 760px) 50vw, (max-width: 1100px) 33vw, (max-width: 1380px) 25vw, 20vw" />
        <MerchStatusBadge handle={product.handle} availableForSale={catalogProduct?.availableForSale} onImage />
      </div>
      <div className="swag-card-body">
        <h3>{product.title}</h3>
        <span className="swag-card-price"><MerchComparePrice
          price={catalogProduct?.priceRange.minVariantPrice ?? { amount: pricing.amount, currencyCode: 'USD' }}
          maxPrice={catalogProduct?.priceRange.maxVariantPrice ?? { amount: pricing.twoXLAmount, currencyCode: 'USD' }}
          isGiftCard={catalogProduct?.isGiftCard}
        />{catalogProduct ? swagPriceLabel(catalogProduct) : preorderPriceLabel(product)}</span>
        <MerchEntryBadge price={catalogProduct?.priceRange.minVariantPrice ?? { amount: pricing.amount, currencyCode: 'USD' }}
          maxPrice={catalogProduct?.priceRange.maxVariantPrice ?? { amount: pricing.twoXLAmount, currencyCode: 'USD' }} isGiftCard={catalogProduct?.isGiftCard} />
      </div>
    </MerchProductLink>
  )
}

export default function MerchPreorders({ catalog = [] }: { catalog?: CollectionProduct[] }) {
  const catalogByHandle = new Map(catalog.map(product => [product.handle, product]))
  return (
    <section className={styles.section} id="preorders" aria-label="MOTION merchandise">
      <div className="wrap">
        <div className="swag-grid">{AVAILABLE_MERCH_PREORDERS.map(product => <PreorderCard key={product.handle} product={product} catalogProduct={catalogByHandle.get(product.handle)} />)}</div>
      </div>
    </section>
  )
}

export async function MerchPreorderPage({ product }: { product: MerchPreorder }) {
  const connectedProduct = await getProduct(product.handle)
  const variants = connectedProduct?.variants.nodes.filter(variant => product.category !== 'Apparel' || variant.selectedOptions.some(option => option.name === 'Size' && (option.value === 'XS' || PREORDER_SIZES.some(size => size === option.value)))) ?? []
  // Only the new design's real Shopify variants may be purchased. Never substitute an older item.
  const purchasableProduct = connectedProduct?.handle === product.handle && variants.length > 0
    ? { ...connectedProduct, variants: { nodes: variants } }
    : null
  const canNotify = Boolean(process.env.NEXT_PUBLIC_KLAVIYO_LIST_ID && process.env.KLAVIYO_PRIVATE_API_KEY)
  const pricing = preorderPricing(product)
  return (
    <MerchEntryProvider>
      <section className={styles.detail}>
        <div className="wrap">
          <MerchBackLink href="/swag#preorders" className="merch-back">All preorder designs</MerchBackLink>
          <div className="merch-detail-grid">
            <div>
              <MerchGallery key={product.handle} images={product.images} title={product.title} />
            </div>
            <div className={styles.info}>
              <MerchStatusBadge handle={product.handle} availableForSale={purchasableProduct?.variants.nodes.some(variant => variant.availableForSale)} />
              <h1>{product.title}</h1>
              <span className={styles.color}>{product.color}</span>
              {purchasableProduct ? <MerchBuyBox product={purchasableProduct} preorder /> : <div className={styles.notice}>
                <div className="merch-buy-price"><MerchComparePrice price={{ amount: pricing.amount, currencyCode: 'USD' }} maxPrice={{ amount: pricing.twoXLAmount, currencyCode: 'USD' }} />{preorderPriceLabel(product)}</div>
                <MerchEntryEstimate price={{ amount: pricing.amount, currencyCode: 'USD' }} maxPrice={{ amount: pricing.twoXLAmount, currencyCode: 'USD' }} />
                <h2>Preorders opening soon</h2>
                <p>{PREORDER_SHIPPING} {PREORDER_PAYMENT}</p>
                {product.category === 'Apparel' && <p>Sizes: S, M, L, XL, 2XL.</p>}
                {canNotify ? <>
                  <p>Get an email when this design is ready to preorder.</p>
                  <SwagNotify productName={product.title} />
                  <p className={styles.caption}>Signing up does not place an order or reserve an item. No payment is taken.</p>
                </> : <Link className={styles.browse} href={product.category === 'Headwear' ? '/swag#cat-headwear' : product.category === 'Apparel' ? '/swag#cat-apparel' : '/swag#current-merch'}>
                  {product.category === 'Headwear' ? 'Shop current headwear' : product.category === 'Apparel' ? 'Shop current apparel' : 'Shop current merch'}
                </Link>}
              </div>}
              <div className={styles.details}>
                <h2>The details</h2>
                <ul>{product.details.map(detail => <li key={detail}>{detail}</li>)}</ul>
              </div>
            </div>
          </div>
        </div>
      </section>
    </MerchEntryProvider>
  )
}
