'use client'

import { useState, useMemo, useCallback, useRef, type ReactNode } from 'react'
import type { Product, ProductVariant } from '@/lib/types'
import { createCart, addToCart, StockUnavailableError } from '@/lib/shopify'
import { useVariantAvailability } from '@/lib/use-variant-availability'
import { trackCommerce } from '@/lib/commerce-events'
import { readCartId, rememberCart, openCart } from '@/lib/cart-session'
import { tagCartWithAffiliate } from '@/lib/affiliate-ref'
import { showToast } from './Toast'
import { klAddedCartItems } from '@/lib/klaviyo'
import { fbAddToCart } from '@/lib/meta-pixel'
import { snapAddCart } from '@/lib/snap-pixel'
import { MerchEntryEstimate } from './MerchEntries'
import MerchComparePrice from './MerchComparePrice'
import { merchCartLine, PREORDER_PAYMENT, PREORDER_SHIPPING } from '@/lib/merch-preorder-terms'
import mafiaStyles from './MafiaBuyBox.module.css'
import { MAFIA_MERCH_CHOICES, mafiaShirtSizes, resolveMafiaVariant, mafiaCartLine, type MafiaMerchChoice } from '@/lib/mafia-merch'

// Merch buy box: pick each option (Size, Color, …), resolve the matching Shopify variant, add 1x to
// the shared cart. Simpler than the pouches BuyBox — merch is a one-time purchase (no subscription,
// no discount codes, no build-a-box). Reuses the exact cart pattern (localStorage id + cart events).

const money = (m: { amount: string; currencyCode: string }) => {
  const n = parseFloat(m.amount)
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: m.currencyCode }).format(n)
  } catch {
    return `$${n.toFixed(2)}`
  }
}

// Distinct option names in order (e.g. ['Size','Color']), each with its distinct values.
function optionsOf(variants: ProductVariant[]): { name: string; values: string[] }[] {
  const map = new Map<string, string[]>()
  for (const v of variants) {
    for (const o of v.selectedOptions) {
      const cur = map.get(o.name) ?? []
      if (!cur.includes(o.value)) cur.push(o.value)
      map.set(o.name, cur)
    }
  }
  // Shopify's default single option is "Title" = "Default Title" for products with no real options.
  const entries = [...map.entries()].filter(([name, vals]) => !(name === 'Title' && vals.length === 1 && vals[0] === 'Default Title'))
  return entries.map(([name, values]) => ({ name, values }))
}

export default function MerchBuyBox({ product, preorder = false, isGiftCard = false, presentation = 'standard', children }: {
  product: Product; preorder?: boolean; isGiftCard?: boolean; presentation?: 'standard' | 'mafia'; children?: ReactNode
}) {
  const variants = useVariantAvailability(product.variants.nodes) ?? product.variants.nodes
  const options = useMemo(() => optionsOf(variants), [variants])
  const isMafia = presentation === 'mafia' || product.handle === 'motion-mafia-box'
  const [merchChoice, setMerchChoice] = useState<MafiaMerchChoice | null>(null)
  const [shirtSize, setShirtSize] = useState('')
  const shirtSizes = isMafia ? mafiaShirtSizes(variants) : []
  const needsSelection = isMafia && (!merchChoice || (merchChoice === 'T-shirt' && !shirtSize))

  // Start on a real, available variant; an ad click should not land on a sold-out default.
  const [selected, setSelected] = useState<Record<string, string>>(() =>
    Object.fromEntries((variants.find(v => v.availableForSale) ?? variants[0])?.selectedOptions.map(o => [o.name, o.value]) ?? []),
  )
  const [action, setAction] = useState<'checkout' | 'cart' | null>(null)
  const [error, setError] = useState('')
  const adding = useRef(false)
  const loading = action !== null

  // Resolve the variant whose options match every selection. With no real options, it's the only one.
  const variant = useMemo(() => {
    if (isMafia) return resolveMafiaVariant(variants, merchChoice, shirtSize)
    if (!options.length) return variants[0] ?? null
    return (
      variants.find((v) => v.selectedOptions.every((o) => selected[o.name] === o.value)) ?? null
    )
  }, [variants, options, selected, isMafia, merchChoice, shirtSize])

  const price = variant?.price ?? product.variants.nodes[0]?.price
  const soldOut = !variant || !variant.availableForSale
  const comparison = (variant ?? (needsSelection ? variants[0] : null))?.compareAtPrice
  const showComparison = comparison && price && comparison.currencyCode === price.currencyCode
    && Number(comparison.amount) > Number(price.amount)
  const mafiaMoney = (value: { amount: string; currencyCode: string }) => new Intl.NumberFormat('en-US', {
    style: 'currency', currency: value.currencyCode, minimumFractionDigits: Number.isInteger(Number(value.amount)) ? 0 : 2,
  }).format(Number(value.amount))

  const add = useCallback(async (destination: 'checkout' | 'cart') => {
    if (!variant || soldOut || adding.current) return
    adding.current = true
    setAction(destination)
    setError('')
    try {
      const lines = [isMafia ? mafiaCartLine(variant) : merchCartLine(variant.id, preorder)]
      let cart
      const storedId = readCartId()
      if (storedId) cart = await addToCart(storedId, lines)
      else cart = await createCart(lines)
      void tagCartWithAffiliate(cart.id).catch(() => {}) // optional attribution must not delay checkout

      rememberCart(cart)

      const value = parseFloat(variant.price.amount)
      try {
        klAddedCartItems(cart, lines)
        fbAddToCart({
          name: product.title,
          id: variant.id,
          price: value,
          quantity: 1,
          value,
        })
        snapAddCart({ price: value, itemIds: [variant.id], category: 'merch', numberItems: 1 })
      } catch { /* Optional tracking must not block buying. */ }
      trackCommerce('add_to_cart', {
        currency: variant.price.currencyCode, value,
        items: [{ item_id: variant.id, item_name: product.title, item_variant: variant.title,
          item_category: 'merch', price: value, quantity: 1 }],
      })
      showToast('Added to cart')
      openCart(cart)
    } catch (error) {
      setError(error instanceof StockUnavailableError ? 'This option is sold out. Please choose another option.' : 'We couldn’t confirm your order. Your selections are saved here. Please try again.')
    } finally {
      adding.current = false
      setAction(null)
    }
  }, [variant, soldOut, product, preorder, isMafia])

  return (
    <div className={`merch-buy${presentation === 'mafia' ? ` ${mafiaStyles.purchase}` : ''}`} id="buy-merch">
      {price && (presentation === 'mafia' ? <div className={mafiaStyles.price}>
        {showComparison && <><span className={mafiaStyles.srOnly}>Original price</span><del>{mafiaMoney(comparison)}</del></>}
        <span className={mafiaStyles.srOnly}>{showComparison ? 'Sale price' : 'Price'}</span><strong>{mafiaMoney(price)}</strong>
      </div> : <div className="merch-buy-price"><MerchComparePrice price={price} isGiftCard={isGiftCard} />{money(price)}</div>)}
      {children}

      {isMafia && <>
        <fieldset className={mafiaStyles.options} disabled={loading}>
          <legend className="merch-opt-label">Choose your merch</legend>
          <div className={`merch-opt-chips ${mafiaStyles.choices}`}>
            {MAFIA_MERCH_CHOICES.map(choice => <button
              key={choice} type="button"
              className={`merch-chip${merchChoice === choice ? ' on' : ''}`}
              aria-pressed={merchChoice === choice}
              onClick={() => { setMerchChoice(choice); setError('') }}
            >{choice === 'T-shirt' ? 'TSHIRT' : 'HAT'}</button>)}
          </div>
        </fieldset>
        {merchChoice === 'T-shirt' && <fieldset className={mafiaStyles.options} disabled={loading}>
          <legend className="merch-opt-label">Shirt size</legend>
          <div className="merch-opt-chips">
            {shirtSizes.map(size => {
              const offered = resolveMafiaVariant(variants, 'T-shirt', size)?.availableForSale
              return <button key={size} type="button"
                className={`merch-chip${shirtSize === size ? ' on' : ''}${offered ? '' : ' oos'}`}
                aria-pressed={shirtSize === size}
                aria-label={offered ? size : `${size} (sold out)`}
                onClick={() => { setShirtSize(size); setError('') }}
              >{size}</button>
            })}
          </div>
        </fieldset>}
        <p className={mafiaStyles.selectionStatus} aria-live="polite">
          {!merchChoice ? 'Choose TSHIRT or HAT to continue.'
            : merchChoice === 'T-shirt' && !shirtSize ? 'Choose your T-shirt size.'
              : soldOut ? `${merchChoice === 'Hat' ? 'Hat boxes' : `T-shirt boxes in ${shirtSize}`} are sold out.`
                : merchChoice === 'Hat' ? 'Your box includes a one-size MOTION MAFIA hat.' : `Your box includes a MOTION MAFIA T-shirt in ${shirtSize}.`}
        </p>
      </>}

      {!isMafia && options.map((opt) => (
        <div key={opt.name} className="merch-opt">
          <div className="merch-opt-label">{opt.name}</div>
          <div className="merch-opt-chips">
            {opt.values.map((val) => {
              // Is any available variant offered for this value given the OTHER current selections?
              const offered = variants.some(
                (v) =>
                  v.availableForSale &&
                  v.selectedOptions.some((o) => o.name === opt.name && o.value === val) &&
                  v.selectedOptions.every((o) => o.name === opt.name || selected[o.name] === o.value),
              )
              return (
                <button
                  key={val}
                  type="button"
                  className={`merch-chip${selected[opt.name] === val ? ' on' : ''}${offered ? '' : ' oos'}`}
                  aria-pressed={selected[opt.name] === val}
                  aria-label={offered ? val : `${val} (sold out)`}
                  disabled={loading}
                  onClick={() => setSelected((s) => ({ ...s, [opt.name]: val }))}
                >
                  {val}
                </button>
              )
            })}
          </div>
        </div>
      ))}

      {price && presentation !== 'mafia' && <MerchEntryEstimate price={price} isGiftCard={isGiftCard} />}
      {preorder && <p className="merch-lede">{PREORDER_SHIPPING} {PREORDER_PAYMENT}</p>}
      <div className="merch-checkout-actions">
        <button className="btn btn-primary btn-lg merch-add" onClick={() => add('cart')} disabled={loading || soldOut} aria-busy={loading} type="button">
          {needsSelection ? 'Choose your options' : soldOut ? 'Sold out' : loading ? 'Adding…' : presentation === 'mafia' ? 'LIMITED STOCK' : `${preorder ? 'Add preorder' : 'Add to cart'} · ${price ? money(price) : ''}`}
        </button>
        <p>One-time purchase. Shipping &amp; tax at checkout.</p>
        {error && <p className="merch-checkout-error" role="alert">{error}</p>}
      </div>
    </div>
  )
}
