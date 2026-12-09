'use client'

import { useState } from 'react'
import Link from 'next/link'
import type { Cart, Product } from '@/lib/types'
import { selectedUpsells, upsellQuantity, type UpsellSelection } from '@/lib/cart-upsells'
import { swagMoney } from '@/lib/swag'
import CartUpsell from './CartUpsell'

export default function CartRecommendations({ products, cart, disabled, busyLine, live, now, eligibleSubtotal, hasSubscription, feedback, onAdd, onBrowse }: {
  products: Product[]; cart: Cart; disabled: boolean; busyLine: string | null; live: boolean; now: number;
  eligibleSubtotal: number; hasSubscription: boolean; feedback: string;
  onAdd: (selections: UpsellSelection[]) => void; onBrowse: () => void;
}) {
  const [variantIds, setVariantIds] = useState<Record<string, string>>({})
  const selections = selectedUpsells(products, variantIds)
  const currency = selections[0]?.variant.price.currencyCode
  const sameCurrency = selections.every(({ variant }) => variant.price.currencyCode === currency)
  const totalCents = selections.reduce((sum, { variant }) => sum + Math.round(Number(variant.price.amount) * 100), 0)
  return <section className="cart-recommendations" aria-labelledby="cart-extras-title">
    <div className="cart-extras-heading"><h4 id="cart-extras-title">{live ? 'Boost your entries' : 'Complete your order'}</h4></div>
    {selections.length > 0 && <p className="cart-extras-intro">{live && !hasSubscription ? 'Merch earns entries for subscribers. ' : ''}Add a favorite or grab them all.</p>}
    {selections.map(({ product, variant }) => <CartUpsell key={product.id} product={product} variant={variant}
      disabled={disabled} busy={busyLine === product.id || busyLine === 'all-upsells'}
      inCart={upsellQuantity(cart, variant.id)} live={live} now={now} hasSubscription={hasSubscription} eligibleSubtotal={eligibleSubtotal}
      onVariantChange={id => setVariantIds(previous => ({ ...previous, [product.id]: id }))}
      onAdd={() => onAdd([{ product, variant }])} />)}
    {selections.length > 1 && sameCurrency && <div className="cart-upsell-bundle">
      <button type="button" className="cart-upsell-add-all" disabled={disabled} onClick={() => onAdd(selections)}>
        {busyLine === 'all-upsells' ? 'Adding items…' : `Add all ${selections.length} · ${swagMoney({ amount: (totalCents / 100).toFixed(2), currencyCode: currency! })}`}
      </button>
      <p>One of each, using the size selected above.</p>
    </div>}
    <p className="cart-upsell-feedback" role="status" aria-live="polite">{feedback}</p>
    <Link className="cart-browse" href="/swag" onClick={onBrowse}>Explore MOTION merch</Link>
  </section>
}
