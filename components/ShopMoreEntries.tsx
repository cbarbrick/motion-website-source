'use client'

import { useRef, useState, type CSSProperties } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import type { CartLine, Product, ProductVariant } from '@/lib/types'
import { subscriptionEntries, SUBSCRIPTION_ENTRIES_PER_DOLLAR } from '@/lib/campaign'
import { canFrontArtwork } from '@/lib/brand'
import { selectedUpsells, upsellCartLines, type UpsellSelection } from '@/lib/cart-upsells'
import { readCartId, rememberCart } from '@/lib/cart-session'
import { addShopExtras, pouchExtras } from '@/lib/shop-extras'
import { klAddedCartItems } from '@/lib/klaviyo'
import { tagCartWithAffiliate } from '@/lib/affiliate-ref'
import { swagDisplayImage, swagMoney } from '@/lib/swag'
import MerchComparePrice from './MerchComparePrice'
import { getMerchPreorder } from '@/lib/merch-preorders'
import { PREORDER_SHIPPING } from '@/lib/merch-preorder-terms'
import { useCampaign } from './CampaignClock'
import MerchImage from './MerchImage'
import styles from './ShopMoreEntries.module.css'

type Category = 'merch' | 'stickers' | 'pouches'
const CATEGORIES: { key: Category; label: string }[] = [
  { key: 'merch', label: 'Merch' }, { key: 'stickers', label: 'Stickers' }, { key: 'pouches', label: 'More pouches' },
]

export default function ShopMoreEntries({ products, variants, initialNow }: {
  products: Product[]; variants: ProductVariant[]; initialNow: number;
}) {
  const { live, now } = useCampaign(initialNow)
  const [category, setCategory] = useState<Category>('merch')
  const [variantIds, setVariantIds] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState<string | null>(null)
  const [feedback, setFeedback] = useState('')
  const [error, setError] = useState(false)
  const adding = useRef(false)
  const merchandise = products.filter(product => category === 'stickers' ? /sticker/i.test(product.handle) : !/sticker/i.test(product.handle))
  const selections = selectedUpsells(merchandise, variantIds)
  const pouches = pouchExtras(variants)
  const currency = selections[0]?.variant.price.currencyCode
  const total = selections.reduce((sum, { variant }) => sum + Math.round(Number(variant.price.amount) * 100), 0) / 100
  const viewCart = () => window.dispatchEvent(new Event('motion:cart-open'))

  async function add(lines: CartLine[], key: string, label: string) {
    if (adding.current || error) return
    adding.current = true
    setBusy(key)
    setFeedback('')
    try {
      const result = await addShopExtras(readCartId(), lines)
      rememberCart(result.cart)
      klAddedCartItems(result.cart, lines, result.before)
      void tagCartWithAffiliate(result.cart.id).catch(() => {})
      setFeedback(result.complete ? `${label} added to your cart.` : 'Some quantities were unavailable. View your cart for the confirmed items.')
    } catch {
      setError(true)
      setFeedback('We couldn’t confirm that update. Review your cart before trying again.')
    } finally {
      adding.current = false
      setBusy(null)
    }
  }

  function addMerch(items: UpsellSelection[], key: string) {
    void add(upsellCartLines(items), key, items.length === 1 ? 'Item' : 'Both items')
  }

  if (!live) return null
  return <section className={styles.section} id="get-more-entries" aria-labelledby="shop-giveaway-title">
    <div className={styles.heading}>
      <div>
        <p className={styles.eyebrow}>MAKE YOUR NEXT MOVE</p>
        <h2 id="shop-giveaway-title">GET MORE <span>ENTRIES</span></h2>
      </div>
      <p className={styles.intro}>Pick your extras. Add one, or a few.<br />Keep building your cart right here.</p>
    </div>
    <div className={styles.filters} role="group" aria-label="Shop extras">
      {CATEGORIES.map(item => <button key={item.key} type="button" aria-pressed={category === item.key}
        onClick={() => setCategory(item.key)}>{item.label}</button>)}
    </div>
    <p className={styles.eligibility}>{SUBSCRIPTION_ENTRIES_PER_DOLLAR} estimated entries per whole $1 on pouch subscriptions. Once subscribed, qualifying merch and stickers count too.</p>
    <div className={styles.grid}>
      {category !== 'pouches' ? selections.map(selection => {
        const { product, variant } = selection
        const preorder = Boolean(getMerchPreorder(product.handle))
        const title = product.title.replace(/\s*\(preorder\)\s*$/i, '')
        const image = swagDisplayImage(product.handle, product.images.nodes[0])
        const options = product.variants.nodes
        const entries = subscriptionEntries(Number(variant.price.amount), new Date(now))
        return <article key={product.id} className={styles.card} aria-label={title} aria-busy={busy === product.id}>
          <Link className={styles.image} href={`/swag/${product.handle}`} aria-label={`View ${title}`}>
            {image && <MerchImage image={image} alt={image.altText ?? title} sizes="(max-width: 650px) 90vw, 45vw" />}
          </Link>
          <div className={styles.body}>
            <p className={styles.kind}>{preorder ? 'PREORDER MERCH' : 'STICKER PACK'}</p>
            <h3><Link href={`/swag/${product.handle}`}>{title}</Link></h3>
            <div className={styles.price}><strong><MerchComparePrice price={variant.price} />{swagMoney(variant.price)}</strong></div>
            {variant.price.currencyCode === 'USD' && <div className={styles.entries}>
              <strong>+{entries.toLocaleString('en-US')}</strong>
              <span>EST. ENTRIES</span>
              <small>for subscribers</small>
            </div>}
            {options.length > 1 && <fieldset className={styles.options} disabled={Boolean(busy) || error}>
              <legend>Choose a size</legend>
              {options.map(option => <button type="button" key={option.id} aria-pressed={variant.id === option.id}
                disabled={!option.availableForSale} aria-label={`${title} size ${option.title}${!option.availableForSale ? ', sold out' : ''}`}
                onClick={() => setVariantIds(previous => ({ ...previous, [product.id]: option.id }))}>{option.title}</button>)}
            </fieldset>}
            {preorder && <p className={styles.terms}>{PREORDER_SHIPPING} Paid in full at checkout.</p>}
            <button className={styles.add} type="button" disabled={Boolean(busy) || error} onClick={() => addMerch([selection], product.id)}
              aria-label={`Add ${title}${options.length > 1 ? ` size ${variant.title}` : ''} to cart`}>
              {busy === product.id ? 'Adding…' : 'Add to cart'}<span aria-hidden="true">+</span>
            </button>
          </div>
        </article>
      }) : pouches.map(offer => <article className={`${styles.card} ${styles.pouch}`} key={offer.variant.id} aria-label={`${offer.flavor.label} subscription`}>
        <div className={styles.pouchImage} style={{ '--pouch-color': offer.flavor.color } as CSSProperties}>
          <Image src={canFrontArtwork(offer.flavor.theme)} alt={`MOTION ${offer.flavor.label} can`} width={1254} height={1254} sizes="192px" />
        </div>
        <div className={styles.body}>
          <div className={styles.pouchHeading}>
            <p className={styles.kind}>3-CAN SUBSCRIPTION</p>
            <h3>{offer.flavor.label}</h3>
          </div>
          <div className={styles.price}><strong>{swagMoney(offer.first)}<small> first box</small></strong></div>
          {offer.first.currencyCode === 'USD' && <div className={styles.entries}>
            <strong>+{subscriptionEntries(Number(offer.first.amount), new Date(now)).toLocaleString('en-US')}</strong>
            <span>EST. ENTRIES</span>
          </div>}
          <div className={styles.pouchTerms}>
            <p className={styles.terms}>Then {swagMoney(offer.renewal)} every month until canceled.</p>
            <p className={styles.terms}>First-box savings apply automatically. Skip or cancel anytime.</p>
          </div>
          <button className={styles.add} type="button" disabled={Boolean(busy) || error}
            onClick={() => void add([offer.line], offer.variant.id, `${offer.flavor.label} 3-can subscription`)}
            aria-label={`Add ${offer.flavor.label} 3-can subscription to cart`}>
            {busy === offer.variant.id ? 'Adding…' : 'Add subscription'}<span aria-hidden="true">+</span>
          </button>
        </div>
      </article>)}
    </div>
    {(category === 'pouches' ? !pouches.length : !selections.length) && <p className={styles.empty}>These picks are unavailable right now. {category === 'pouches' ? <a href="#choose-flavors">Build your box above.</a> : <Link href="/swag">Browse all merch.</Link>}</p>}
    <div className={styles.footer}>
      {category !== 'pouches' && selections.length === 2 && selections.every(({ variant }) => variant.price.currencyCode === currency) &&
        <button className={styles.bundle} type="button" disabled={Boolean(busy) || error} onClick={() => addMerch(selections, 'both')}>
          {busy === 'both' ? 'Adding…' : `Add both · ${swagMoney({ amount: total.toFixed(2), currencyCode: currency! })}`}
        </button>}
      {category === 'pouches' ? <a href="#choose-flavors">Build your own mix →</a> : <Link href="/swag">Shop all merch →</Link>}
      <button className={styles.cartLink} type="button" onClick={viewCart}>View cart →</button>
    </div>
    <div className={styles.feedback} role={error ? 'alert' : 'status'} aria-live="polite">
      {feedback}{error && <button type="button" onClick={() => { viewCart(); setError(false) }}>Review cart</button>}
    </div>
    <p className={styles.rules}>Estimated entries are calculated after discounts, before tax and shipping. No purchase necessary. A purchase will not improve your chances of winning. <a href="/win/rules#mail">Free mail-in entry</a>. Eligibility and <a href="/win/rules">official rules</a> apply.</p>
  </section>
}
