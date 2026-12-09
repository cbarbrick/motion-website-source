'use client'

import { usePathname } from 'next/navigation'
import { useState, useEffect, useCallback, useRef, type MouseEvent } from 'react'
import { readCartId, rememberCart, forgetCart } from '@/lib/cart-session'
import { trackCheckout, trackCommerce } from '@/lib/commerce-events'
import { trackShopEvent } from '@/lib/cro-analytics'
import { ensureCartReferral, updateCartLine, removeCartLines, addToExistingCart, getMerchProducts, getProduct, prepareCartCheckout, AVAILABILITY_EVENT, StockUnavailableError } from '@/lib/shopify'
import { isBrendanCart, isBrendanPage } from '@/lib/referral-code'
import { subscribeCartPouches } from '@/lib/cart-subscription-api'
import type { SubscriptionUpgrade } from '@/lib/cart-subscription'
import type { Cart, CartLineNode, Product, ProductVariant } from '@/lib/types'
import { mafiaCartSelection } from '@/lib/mafia-merch'
import { klTrack, klCartProperties, klAddedCartItems } from '@/lib/klaviyo'
import { snapStartCheckout } from '@/lib/snap-pixel'
import { checkoutUrlForCart } from '@/lib/checkout-url'
import { swagDisplayImage, swagCategoryKey } from '@/lib/swag'
import { isHiddenMerchPreorder } from '@/lib/merch-preorders'
import { upsellCartLines, confirmedUpsells, type UpsellSelection } from '@/lib/cart-upsells'
import { cartEntryEstimate, cartLineCents } from '@/lib/cart-entries'
import { BUNDLE_EXPERIMENT } from '@/lib/bundle-experiment'
import { SHIPPING_PROTECTION, protectionVariant, protectionState, protectionCartLine, removalLineIds } from '@/lib/shipping-protection'
import { useCampaign } from './CampaignClock'
import MerchImage from './MerchImage'
import CartRecommendations from './CartRecommendations'
import ShippingProtection from './ShippingProtection'
import CartSubscriptionUpgrade from './CartSubscriptionUpgrade'
import { cartSavings, cartPriceSignature, cartAppliedOffers } from '@/lib/cart-savings'
import './CartDrawer.css'

const FEATURED_CART_MERCH = ['preorder-washed-charcoal-zip-hoodie', 'preorder-forest-camo-trucker', 'motion-is-for-lovers-sticker-pack']

function recommendationRank(product: { handle: string; title: string; productType?: string }) {
  const featured = FEATURED_CART_MERCH.indexOf(product.handle)
  if (featured >= 0) return featured
  const category = swagCategoryKey(product)
  return FEATURED_CART_MERCH.length + (category === 'stickers' ? 0 : ['headwear', 'apparel'].includes(category) ? 1 : 2)
}

function money(amount: number, currency: string) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amount)
}
function flavorOf(line: CartLineNode) {
  return line.merchandise.selectedOptions.find(o => o.name.toLowerCase() === 'flavor')?.value
    ?? (line.merchandise.title === 'Default Title' ? '' : line.merchandise.title)
}

export default function CartDrawer() {
  const pathname = usePathname()
  return <CartDrawerContent key={isBrendanPage(pathname) ? 'brendan' : 'shop'} />
}

function CartDrawerContent() {
  const [open, setOpen] = useState(false)
  const [cart, setCart] = useState<Cart | null>(null)
  const [loading, setLoading] = useState(false)
  const [busyLine, setBusyLine] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [merchHandles, setMerchHandles] = useState<string[]>([])
  const [recommendations, setRecommendations] = useState<Product[]>([])
  const [catalogLoaded, setCatalogLoaded] = useState(false)
  const [protectionOffer, setProtectionOffer] = useState<ProductVariant | null>(null)
  const [subscriptionProduct, setSubscriptionProduct] = useState<Product | null>(null)
  const [subscriptionLoaded, setSubscriptionLoaded] = useState(false)
  const [subscriptionFeedback, setSubscriptionFeedback] = useState('')
  const subscriptionSummary = useRef<HTMLDivElement>(null)
  const [cartNeedsRefresh, setCartNeedsRefresh] = useState(false)
  const [upsellFeedback, setUpsellFeedback] = useState('')
  const updating = useRef(false)
  const revision = useRef(0)
  const dialog = useRef<HTMLDialogElement>(null)
  const { live, now } = useCampaign(0)

  useEffect(() => {
    const onAvailability = (event: Event) => {
      const rows = (event as CustomEvent<Record<string, boolean>>).detail
      setCart(current => {
        if (!current || !current.lines.nodes.some(line => typeof rows?.[line.merchandise.id] === 'boolean' && rows[line.merchandise.id] !== line.merchandise.availableForSale)) return current
        return { ...current, lines: { ...current.lines, nodes: current.lines.nodes.map(line => typeof rows?.[line.merchandise.id] === 'boolean'
          ? { ...line, merchandise: { ...line.merchandise, availableForSale: rows[line.merchandise.id] } } : line) } }
      })
    }
    window.addEventListener(AVAILABILITY_EVENT, onAvailability)
    return () => window.removeEventListener(AVAILABILITY_EVENT, onAvailability)
  }, [])

  const applyCart = useCallback((next: Cart | null) => {
    setCart(next)
    setCartNeedsRefresh(false)
    setUpsellFeedback('')
    setSubscriptionFeedback('')
    if (next) rememberCart(next)
    else forgetCart()
  }, [])

  const refresh = useCallback(async () => {
    if (updating.current) return
    const version = ++revision.current
    const id = readCartId()
    if (!id) { setCart(null); return }
    setLoading(true)
    setError('')
    try {
      const [next, product] = await Promise.all([ensureCartReferral(id), getProduct('motion-limitless-pouches')])
      if (version === revision.current) {
        applyCart(next)
        setSubscriptionProduct(product)
        setSubscriptionLoaded(true)
      }
    } catch {
      if (version === revision.current) setError('We couldn’t refresh your cart. Your saved order is still here. Try again.')
    } finally {
      if (version === revision.current) setLoading(false)
    }
  }, [applyCart])

  useEffect(() => {
    const onOpen = (event: Event) => {
      setOpen(true)
      const next = (event as CustomEvent<Cart>).detail
      if (next?.id && next.lines) {
        ++revision.current
        applyCart(next)
        setLoading(false)
        setError('')
      } else void refresh()
      trackShopEvent('view_cart', { source: next?.id ? 'add_to_cart' : 'header' })
    }
    const onReturnToCart = () => {
      if (window.location.hash !== '#cart') return
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
      setOpen(true)
      void refresh()
      trackShopEvent('view_cart', { source: 'checkout_return' })
    }
    window.addEventListener('motion:cart-open', onOpen)
    window.addEventListener('hashchange', onReturnToCart)
    const initialReturn = window.requestAnimationFrame(onReturnToCart)
    return () => {
      window.cancelAnimationFrame(initialReturn)
      window.removeEventListener('motion:cart-open', onOpen)
      window.removeEventListener('hashchange', onReturnToCart)
    }
  }, [refresh, applyCart])

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    if (!open) {
      if (element.open) element.close()
      return
    }
    if (!element.open) element.showModal()
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [open])

  useEffect(() => {
    if (!open) return
    let active = true
    // Draft, unpublished, unavailable, or differently priced services are never offered.
    void getProduct(SHIPPING_PROTECTION.handle).then(product => {
      if (active) setProtectionOffer(protectionVariant(product))
    })
    void getProduct('motion-limitless-pouches').then(product => {
      if (active) { setSubscriptionProduct(product); setSubscriptionLoaded(true) }
    })
    return () => { active = false }
  }, [open])

  // Catalog failure never prevents checkout. Only real, available merch can be offered.
  useEffect(() => {
    if (!open || catalogLoaded) return
    let active = true
    void (async () => {
      const catalog = (await getMerchProducts()).filter(product => !product.isGiftCard && product.handle !== SHIPPING_PROTECTION.handle)
      if (!active) return
      setMerchHandles(catalog.map(product => product.handle))
      const candidates = catalog.filter(product => product.availableForSale && !isHiddenMerchPreorder(product.handle) && product.handle !== 'preorder-washed-black-cap')
        .sort((a, b) => recommendationRank(a) - recommendationRank(b))
        .slice(0, 4)
      const products = await Promise.all(candidates.map(product => getProduct(product.handle)))
      if (!active) return
      setRecommendations(products.filter((product): product is Product => Boolean(product?.variants.nodes.some(variant => variant.availableForSale))))
      setCatalogLoaded(true)
    })().catch(() => { if (active) setCatalogLoaded(true) })
    return () => { active = false }
  }, [open, catalogLoaded])

  const changeQty = async (line: CartLineNode, nextQty: number) => {
    if (!cart || updating.current || loading || cartNeedsRefresh || !Number.isSafeInteger(nextQty)) return
    updating.current = true
    ++revision.current
    setBusyLine(line.id)
    setError('')
    try {
      applyCart(nextQty < 1 ? await removeCartLines(cart.id, removalLineIds(cart, line.id)) : await updateCartLine(cart.id, line.id, nextQty))
    } catch (error) {
      setError(error instanceof StockUnavailableError ? 'This item is sold out. Remove it from your cart to continue.' : 'That change didn’t go through. Your quantities are unchanged. Please try again.')
    } finally { updating.current = false; setBusyLine(null) }
  }

  const changeProtection = async (selected: boolean) => {
    if (!cart || updating.current || loading || cartNeedsRefresh) return
    const state = protectionState(cart)
    if (selected === state.selected || (selected && (!state.eligible || !protectionOffer))) return
    updating.current = true
    ++revision.current
    setBusyLine('shipping-protection')
    setError('')
    try {
      applyCart(selected
        ? await addToExistingCart(cart.id, [protectionCartLine()])
        : await removeCartLines(cart.id, state.protection.map(line => line.id)))
    } catch {
      setCartNeedsRefresh(true)
      setError('We couldn’t confirm the protection change. Refresh your cart before continuing.')
    } finally { updating.current = false; setBusyLine(null) }
  }

  const addUpsells = async (selections: UpsellSelection[]) => {
    if (!cart || updating.current || loading || cartNeedsRefresh || !selections.length) return
    updating.current = true
    ++revision.current
    setBusyLine(selections.length > 1 ? 'all-upsells' : selections[0].product.id)
    setError('')
    setUpsellFeedback('')
    try {
      const next = await addToExistingCart(cart.id, upsellCartLines(selections))
      applyCart(next)
      klAddedCartItems(next, upsellCartLines(selections), cart)
      const added = confirmedUpsells(cart, next, selections)
      setUpsellFeedback(added.length === selections.length
        ? `${added.length === 1 ? 'Item' : `All ${added.length} items`} added to your cart.`
        : 'Some items could not be added in the requested quantity. Your cart shows the confirmed items.')
      for (const { product, variant } of added) {
        trackCommerce('add_to_cart', { currency: variant.price.currencyCode, value: Number(variant.price.amount),
          items: [{ item_id: variant.id, item_name: product.title, item_variant: variant.title, item_category: 'merch', price: Number(variant.price.amount), quantity: 1 }] })
        trackShopEvent('cart_upsell_added', { item_id: variant.id, value: Number(variant.price.amount), currency: variant.price.currencyCode })
      }
    } catch {
      setCartNeedsRefresh(true)
      setError('We couldn’t confirm the added items. Refresh your cart before trying again or checking out.')
    }
    finally { updating.current = false; setBusyLine(null) }
  }

  const lines = cart?.lines.nodes ?? []
  const protection = cart ? protectionState(cart) : null
  const itemLines = protection?.items ?? []
  const itemCount = itemLines.reduce((sum, line) => sum + line.quantity, 0)
  const estimate = cart ? cartEntryEstimate(cart, merchHandles, new Date(now)) : null
  const upsells = recommendations.slice(0, 3)
  const busy = loading || Boolean(busyLine)
  const mutationsBlocked = busy || cartNeedsRefresh
  const soldOutLines = itemLines.filter(line => line.merchandise.availableForSale === false)
  const checkoutBlocked = soldOutLines.length > 0 || mutationsBlocked || Boolean(cart?.promotionError) || protection?.valid === false || itemCount === 0
  const currency = cart?.cost.totalAmount.currencyCode ?? 'USD'
  const subtotal = lines.reduce((sum, line) => sum + cartLineCents(line), 0) / 100
  const savings = cart && !cartNeedsRefresh && !busy ? cartSavings(cart) : null
  const appliedOffers = cart && !cartNeedsRefresh && !busy ? cartAppliedOffers(cart) : []
  const pouchSubscriptions = itemLines.filter(line => line.quantity > 0 && line.sellingPlanAllocation && line.merchandise.product.handle === 'motion-limitless-pouches')
  const renewalConfirmed = pouchSubscriptions.every(line => Boolean(line.sellingPlanAllocation?.priceAdjustments?.length))
  const renewal = pouchSubscriptions.reduce((sum, line) => sum + Number(line.sellingPlanAllocation?.priceAdjustments?.at(-1)?.price.amount ?? 0) * line.quantity, 0)

  const upgradeSubscription = async (quote: SubscriptionUpgrade) => {
    if (!cart || updating.current || mutationsBlocked) return
    updating.current = true
    ++revision.current
    setBusyLine('subscription-upgrade')
    setError('')
    try {
      const next = await subscribeCartPouches(cart, quote)
      applyCart(next)
      setSubscriptionFeedback(`${quote.count} cans switched to monthly delivery. Review your subscription below before checkout.`)
      window.requestAnimationFrame(() => subscriptionSummary.current?.focus())
    } catch (error) {
      setCartNeedsRefresh(true)
      setError(error instanceof Error ? error.message : 'We couldn’t confirm your subscription change. Refresh your cart before continuing.')
    } finally { updating.current = false; setBusyLine(null) }
  }

  const continueCheckout = async (event: MouseEvent<HTMLButtonElement>) => {
    if (!cart || updating.current || checkoutBlocked) { event.preventDefault(); return }
    let checkoutCart = cart
    {
      event.preventDefault()
      updating.current = true
      setBusyLine('referral-checkout')
      setError('')
      try {
        const confirmed = await ensureCartReferral(cart.id)
        if (!confirmed) throw new Error('Cart expired')
        checkoutCart = confirmed
        applyCart(confirmed)
        if (confirmed.promotionError) { setError(confirmed.promotionError); return }
        if (cartPriceSignature(confirmed) !== cartPriceSignature(cart)) {
          setError('Your cart has updated. Review the latest prices, then continue to checkout.')
          return
        }
        if (protectionState(confirmed).valid === false) throw new Error('Remove unconfirmed shipping protection before continuing.')
        checkoutCart = await prepareCartCheckout(confirmed)
      } catch (error) {
        setCartNeedsRefresh(!(error instanceof StockUnavailableError))
        setError(error instanceof Error ? error.message : 'We couldn’t prepare your checkout. Refresh your cart and try again.')
        return
      } finally { updating.current = false; setBusyLine(null) }
    }
    try { klTrack('Started Checkout', klCartProperties(checkoutCart)) } catch { /* Optional. */ }
    try { snapStartCheckout({ price: Number(checkoutCart.cost.totalAmount.amount), itemIds: checkoutCart.lines.nodes.map(line => line.merchandise.id), numberItems: checkoutCart.totalQuantity }) } catch { /* Optional. */ }
    try { trackCheckout(checkoutCart) } catch { /* Optional analytics must never block checkout. */ }
    const groups = new Set(lines.filter(line => line.attributes?.some(attribute => attribute.key === '_motion_experiment' && attribute.value === BUNDLE_EXPERIMENT))
      .map(line => line.attributes?.find(attribute => attribute.key === '_motion_variant')?.value).filter(value => value === 'control' || value === 'larger'))
    if (groups.size === 1) trackShopEvent('experiment_checkout', { experiment_id: BUNDLE_EXPERIMENT, experiment_variant: [...groups][0]!, value: subtotal, currency })
    window.location.assign(checkoutUrlForCart(checkoutCart))
  }

  return <dialog ref={dialog} className={`cart-drawer-root${open ? ' open' : ''}`} aria-label="Shopping cart"
    onCancel={() => setOpen(false)} onClose={() => setOpen(false)}>
    <div className="cart-backdrop" onClick={() => setOpen(false)} />
    <div className="cart-panel">
      <div className="cart-head">
        <h3>Your cart{itemCount > 0 && <span className="cart-count">{itemCount}</span>}</h3>
        <button className="cart-close" aria-label="Close cart" onClick={() => setOpen(false)}>✕</button>
      </div>
      {error && <div className="cart-error" role="alert"><p>{error}</p>
        <button type="button" disabled={busy} onClick={() => void refresh()}>Refresh cart</button>
      </div>}
      {!cart || !lines.length ? <div className="cart-empty">
        {loading ? <p>Loading…</p> : <><p>{error ? 'Your saved cart could not be loaded.' : 'Your cart is empty.'}</p><a className="btn btn-primary" href="/shop" onClick={() => setOpen(false)}>Shop MOTION</a></>}
      </div> : <>
        <div className="cart-scroll">
          {soldOutLines.length > 0 && <p className="cart-error" role="alert">An item in your cart is sold out. Remove it before continuing to checkout.</p>}
          {appliedOffers.length > 0 && <section className="cart-applied-offers" aria-label="Applied discounts" role="status" aria-live="polite">
            {appliedOffers.map(offer => <p key={offer}><span aria-hidden="true">✓ </span>{offer}</p>)}
          </section>}
          {live && <section className="cart-entry-card" aria-label="Estimated giveaway entries">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/campaign/urus-vegas.webp" alt="MOTION Lamborghini Urus giveaway" width="128" height="85" />
            <div aria-live="polite" aria-atomic="true">
              <span>YOUR ESTIMATED URUS ENTRIES</span>
              <strong>{estimate ? (estimate.hasSubscription ? estimate.entries : estimate.subscriberEntries).toLocaleString('en-US') : 'At checkout'}</strong>
              <p>{estimate && !estimate.hasSubscription ? 'Estimated for existing subscribers' : 'Estimated entries with this order'}</p>
            </div>
            <p className="cart-entry-explanation">These are estimated entries. <a href="/win">Visit the giveaway page</a> and review all necessary rules and requirements for your entries to count.</p>
            <p className="cart-entry-explanation">{estimate?.hasSubscription ? 'Your subscription and other products in this cart count together toward your estimate.' : 'This estimate requires a previous paid subscription. Use your subscription email at checkout, or add a subscription to this order.'} After discounts, before tax and shipping. Shipping protection and gift cards are excluded.</p>
            <a href="/win/rules#mail">No purchase necessary. Free entry &amp; official rules.</a>
          </section>}
          <div className="cart-lines">
            {itemLines.map(line => {
              const source = line.merchandise.image
              const image = swagDisplayImage(line.merchandise.product.handle ?? '', source ? { ...source, width: 900, height: 900 } : null)
              const final = cartLineCents(line) / 100
              const original = (savings?.lines.find(item => item.id === line.id)?.regularCents ?? Math.round(Number(line.cost.subtotalAmount.amount) * 100)) / 100
              return <div className="cart-line" key={line.id} aria-busy={busyLine === line.id}>
                <div className="cart-thumb">{image?.url.startsWith('/merch-images/') ? <MerchImage image={image} alt={image.altText ?? line.merchandise.product.title} sizes="64px" /> : image &&
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={image.url} alt={image.altText ?? line.merchandise.product.title} />}
                </div>
                <div className="cart-line-info">
                  <div className="cart-line-title">{line.merchandise.product.title}</div>
                  <div className="cart-line-meta">{mafiaCartSelection(line) ?? flavorOf(line)}</div>
                  {line.attributes?.some(attribute => attribute.key === 'Order type' && attribute.value === 'Preorder') && <div className="cart-line-meta">Preorder · {line.attributes.find(attribute => attribute.key === 'Estimated shipping')?.value}. Paid in full at checkout.</div>}
                  {line.sellingPlanAllocation && <div className="cart-line-sub">{line.sellingPlanAllocation.sellingPlan.name}</div>}
                  <div className="cart-qty">
                    <button aria-label={`Decrease ${flavorOf(line) || line.merchandise.product.title} quantity`} disabled={mutationsBlocked} onClick={() => void changeQty(line, line.quantity - 1)}>−</button>
                    <span>{line.quantity}</span>
                    {line.merchandise.availableForSale === false && <span>Sold out</span>}
                    <button aria-label={`Increase ${flavorOf(line) || line.merchandise.product.title} quantity`} disabled={mutationsBlocked || line.merchandise.availableForSale === false} onClick={() => void changeQty(line, line.quantity + 1)}>+</button>
                    <button className="cart-remove" aria-label={`Remove ${flavorOf(line) || line.merchandise.product.title}`} disabled={mutationsBlocked} onClick={() => void changeQty(line, 0)}>Remove</button>
                  </div>
                </div>
                <div className="cart-line-price"><span>{money(final, currency)}</span>{final < original && <s className="cart-line-was">{money(original, currency)}</s>}</div>
              </div>
            })}
          </div>
          {protection && (protection.selected || (protection.eligible && protectionOffer)) && <div className="cart-protection-choice"><ShippingProtection
            selected={protection.selected} disabled={mutationsBlocked} busy={busyLine === 'shipping-protection'}
            onChange={selected => void changeProtection(selected)} /></div>}
          <CartRecommendations products={upsells} cart={cart} disabled={mutationsBlocked} busyLine={busyLine}
            live={live} now={now} hasSubscription={estimate?.hasSubscription ?? false} eligibleSubtotal={estimate?.eligibleSubtotal ?? 0}
            feedback={upsellFeedback} onAdd={selections => void addUpsells(selections)} onBrowse={() => setOpen(false)} />
        </div>
        <div className="cart-foot">
          <CartSubscriptionUpgrade cart={cart} product={subscriptionProduct} loaded={subscriptionLoaded}
            disabled={mutationsBlocked} busy={busyLine === 'subscription-upgrade'} now={now} onUpgrade={quote => void upgradeSubscription(quote)} />
          {protection?.selected && <div className="cart-protection-total"><span>Shipping protection</span><span>{money(protection.protection.reduce((sum, line) => sum + cartLineCents(line), 0) / 100, currency)}</span></div>}
          {protection?.valid === false && <p className="cart-protection-error" role="alert">Shipping protection could not be confirmed at $5.99 for this order. Remove it to continue.</p>}
          <div className="cart-subtotal"><span>{protection?.selected ? 'Subtotal' : 'Items subtotal'}</span><span>{money(subtotal, currency)}</span></div>
          {cart.promotionError && <div role="alert"><p>{cart.promotionError}</p><button type="button" onClick={() => void refresh()} disabled={busy}>Refresh offers</button></div>}
          {subscriptionFeedback && <p className="cart-note" role="status">{subscriptionFeedback}</p>}
          {pouchSubscriptions.length > 0 && <div ref={subscriptionSummary} tabIndex={-1} className="cart-subscription-summary" aria-label="Subscription summary">
            <p>{pouchSubscriptions.reduce((sum, line) => sum + line.quantity, 0)} cans monthly. {renewalConfirmed ? <>Then <b>{money(renewal, currency)}/month</b> until canceled.</> : 'Confirm the recurring amount at checkout.'} Skip or cancel anytime.</p>
          </div>}
          {savings && <div className="cart-savings" aria-label="Total savings" role="status" aria-live="polite" aria-atomic="true">
            <div><strong>You save</strong><strong>{money(savings.savingsCents / 100, currency)}</strong></div>
            <p><s>{money(savings.regularCents / 100, currency)}</s> regular price · <b>{money(savings.chargedCents / 100, currency)}</b> today.</p>
            <p>Includes subscription, sale and discount savings. Before shipping and tax.</p>
          </div>}
          {isBrendanCart(cart.attributes) && <p className="cart-note" role="status">Supporting Brendan Allen · ALLIN</p>}
          <p className="cart-note">Final discounts, shipping &amp; taxes confirmed at checkout.</p>
          <button type="button" className="btn btn-primary btn-lg" disabled={checkoutBlocked} style={{ width: '100%' }} onClick={continueCheckout}>{busy ? 'Updating cart…' : 'Continue to checkout'}</button>
          <button className="cart-continue" onClick={() => setOpen(false)}>Continue shopping</button>
        </div>
      </>}
    </div>
  </dialog>
}
