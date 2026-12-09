'use client'

import { useEffect, useRef, useState, type MouseEvent } from 'react'
import type { Cart, Product } from '@/lib/types'
import { selectedUpsells, upsellQuantity, type UpsellSelection } from '@/lib/cart-upsells'
import { swagMoney } from '@/lib/swag'
import { checkoutUrlForCart } from '@/lib/checkout-url'
import CartUpsell from './CartUpsell'

export default function CheckoutOffer({ cart, products, busyLine, disabled, checkoutBlocked, now, hasSubscription, eligibleSubtotal, subtotal, feedback, error, onAdd, onBack, onRefresh, onCheckout }: {
  cart: Cart; products: Product[]; busyLine: string | null; disabled: boolean; checkoutBlocked: boolean;
  now: number; hasSubscription: boolean; eligibleSubtotal: number; subtotal: string; feedback: string; error: string;
  onAdd: (selections: UpsellSelection[]) => void; onBack: () => void; onRefresh: () => void;
  onCheckout: (event: MouseEvent<HTMLAnchorElement>) => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  const [variantIds, setVariantIds] = useState<Record<string, string>>({})
  const selections = selectedUpsells(products, variantIds)
  const currency = selections[0]?.variant.price.currencyCode
  const sameCurrency = selections.every(({ variant }) => variant.price.currencyCode === currency)
  const totalCents = selections.reduce((sum, { variant }) => sum + Math.round(Number(variant.price.amount) * 100), 0)

  useEffect(() => { heading.current?.focus() }, [])

  return <>
    <header className="checkout-offer-head">
      <span className="checkout-offer-eyebrow">DON’T LEAVE YET</span>
      <button type="button" className="cart-close" aria-label="Back to cart" onClick={onBack}>✕</button>
      <h2 id="checkout-offer-title" ref={heading} tabIndex={-1}>GET MORE <span>ENTRIES.</span></h2>
      <p>Add a favorite before you check out. {hasSubscription ? 'Your subscription unlocks merch entries.' : 'Merch earns entries once you have subscribed.'}</p>
    </header>
    <div className="checkout-offer-scroll">
      {error && <div className="cart-error" role="alert"><p>{error}</p><button type="button" disabled={Boolean(busyLine)} onClick={onRefresh}>Refresh cart</button></div>}
      <div className="checkout-offer-products">
        {selections.map(({ product, variant }) => <CartUpsell key={product.id} product={product} variant={variant}
          disabled={disabled} busy={busyLine === product.id || busyLine === 'all-upsells'}
          inCart={upsellQuantity(cart, variant.id)} live now={now} hasSubscription={hasSubscription} eligibleSubtotal={eligibleSubtotal}
          onVariantChange={id => setVariantIds(previous => ({ ...previous, [product.id]: id }))}
          onAdd={() => onAdd([{ product, variant }])} />)}
      </div>
      {selections.length > 1 && sameCurrency && <div className="checkout-offer-bundle">
        <button type="button" className="cart-upsell-add-all" disabled={disabled} onClick={() => onAdd(selections)}>
          {busyLine === 'all-upsells' ? 'Adding items…' : `Add all ${selections.length} · ${swagMoney({ amount: (totalCents / 100).toFixed(2), currencyCode: currency! })}`}
        </button>
        <p>One of each, with your selected size.</p>
      </div>}
      <p className="checkout-offer-rules">Estimated entries are based on qualifying spend after discounts. Final eligibility is confirmed after payment. <a href="/win/rules#mail" target="_blank" rel="noopener">No purchase necessary. Free entry &amp; rules.</a></p>
    </div>
    <footer className="cart-foot checkout-offer-foot">
      <p className="cart-upsell-feedback" role="status" aria-live="polite">{feedback}</p>
      <div className="cart-subtotal"><span>Current subtotal</span><span>{subtotal}</span></div>
      <p className="cart-note">Shipping &amp; taxes confirmed at checkout.</p>
      <a className="btn btn-primary btn-lg" href={checkoutBlocked ? undefined : checkoutUrlForCart(cart)} aria-disabled={checkoutBlocked} onClick={onCheckout}>
        {busyLine ? 'Updating cart…' : feedback ? 'Continue to checkout' : 'Skip & continue to checkout'}
      </a>
      <button type="button" className="cart-continue" onClick={onBack}>Back to cart</button>
    </footer>
  </>
}
