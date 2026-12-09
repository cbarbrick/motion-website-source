'use client'

import type { Product, ProductVariant } from '@/lib/types'
import { swagDisplayImage, swagMoney } from '@/lib/swag'
import { getMerchPreorder } from '@/lib/merch-preorders'
import { subscriptionEntries } from '@/lib/campaign'
import { PREORDER_SHIPPING } from '@/lib/merch-preorder-terms'
import MerchImage from './MerchImage'
import MerchComparePrice from './MerchComparePrice'
import { merchStatusLabel } from '@/lib/merch-status'

export default function CartUpsell({ product, variant, disabled, busy, inCart, live, now, eligibleSubtotal, hasSubscription, onVariantChange, onAdd }: {
  product: Product; variant: ProductVariant; disabled: boolean; busy: boolean; inCart: number; live: boolean; now: number;
  eligibleSubtotal: number; hasSubscription: boolean; onVariantChange: (variantId: string) => void;
  onAdd: () => void;
}) {
  const variants = product.variants.nodes
  const hasSizes = variants.some(variant => variant.selectedOptions.some(option => option.name.toLowerCase() === 'size'))
  const preorder = Boolean(getMerchPreorder(product.handle))
  const title = preorder ? product.title.replace(/\s*\(preorder\)\s*$/i, '') : product.title
  const image = swagDisplayImage(product.handle, product.images.nodes[0])
  const amount = Number(variant.price.amount)
  const extraEntries = subscriptionEntries(eligibleSubtotal + amount, new Date(now)) - subscriptionEntries(eligibleSubtotal, new Date(now))
  return <article className="cart-upsell" aria-label={title} aria-busy={busy}>
    <a className="cart-upsell-image" href={`/swag/${product.handle}`} aria-label={`View ${title}`}>
      {image && <MerchImage image={image} alt={image.altText ?? title} sizes="88px" />}
    </a>
    <div className="cart-upsell-content">
      <a className="cart-upsell-title" href={`/swag/${product.handle}`}>{title}</a>
      {live && variant.price.currencyCode === 'USD' && <p className="cart-upsell-entries">+{extraEntries.toLocaleString('en-US')} est. entries{!hasSubscription && <span>for subscribers</span>}</p>}
      <div className="cart-upsell-price"><span className="cart-upsell-amount"><MerchComparePrice price={variant.price} />{swagMoney(variant.price)}</span><span className="cart-upsell-preorder">{merchStatusLabel(product.handle)}</span></div>
    </div>
    {variants.length > 1 && <fieldset className="cart-upsell-options" disabled={disabled} aria-label={`${product.title} ${hasSizes ? 'size' : 'option'}`}>
      <legend>{hasSizes ? 'Choose a size' : 'Choose an option'}</legend>
      <div className="cart-upsell-sizes">
        {variants.map(item => <button key={item.id} type="button" className="cart-upsell-size"
          aria-pressed={variant.id === item.id} disabled={!item.availableForSale}
          onClick={() => onVariantChange(item.id)}>
          {item.title}{!item.availableForSale && <small>Sold out</small>}
        </button>)}
      </div>
    </fieldset>}
    {preorder && <p className="cart-upsell-terms">{PREORDER_SHIPPING} Paid in full at checkout.</p>}
    <div className="cart-upsell-actions">
      <span>{inCart > 0 ? `✓ ${inCart} in cart${hasSizes ? ` · ${variant.title}` : ''}` : 'Quick add'}</span>
      <button type="button" className="cart-upsell-add" disabled={disabled} onClick={onAdd}
        aria-label={`Add ${title}${hasSizes ? ` size ${variant.title}` : ''} to cart`}>
        {busy ? 'Adding…' : inCart > 0 ? 'Add another +' : 'Add +'}
      </button>
    </div>
  </article>
}
