'use client'

import { useEffect, useRef, useState } from 'react'
import type { ProductVariant, SellingPlan } from '@/lib/types'
import { capsulePricing, CAPSULE_FIRST_ORDER_CODE } from '@/lib/capsules'
import { prepareCapsuleOrder } from '@/lib/capsules-cart'
import { useVariantAvailability } from '@/lib/use-variant-availability'
import { StockUnavailableError } from '@/lib/shopify'
import { readCartId, rememberCart, openCart } from '@/lib/cart-session'
import { tagCartWithAffiliate } from '@/lib/affiliate-ref'
import { klAddedCartItems } from '@/lib/klaviyo'
import { fbAddToCart } from '@/lib/meta-pixel'
import { snapAddCart } from '@/lib/snap-pixel'
import { trackCommerce } from '@/lib/commerce-events'
import styles from './Capsules.module.css'
import ProductGiveawayNote from './ProductGiveawayNote'

interface Props { variants?: ProductVariant[]; sellingPlan?: SellingPlan | null }

export default function CapsulesBuyBox({ variants: initialVariants, sellingPlan }: Props) {
  const variants = useVariantAvailability(initialVariants)
  const variant = variants?.find(item => item.availableForSale) ?? variants?.[0]
  const pricing = variant ? capsulePricing(variant, sellingPlan) : null
  const hasSubscription = Boolean(sellingPlan && pricing?.subscription !== null && pricing?.subscription !== undefined)
  const [plan, setPlan] = useState<'sub' | 'once'>(hasSubscription ? 'sub' : 'once')
  const [quantity, setQuantity] = useState(1)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [reviewBag, setReviewBag] = useState(false)
  const [showSticky, setShowSticky] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const inFlight = useRef(false)
  const isSub = plan === 'sub' && hasSubscription
  const perBottle = (isSub ? pricing?.first : pricing?.regular) ?? 0
  const total = Math.round(perBottle * quantity * 100) / 100
  const renewal = Math.round((pricing?.renewal ?? 0) * quantity * 100) / 100
  const regularTotal = (pricing?.regular ?? 0) * quantity
  const money = (value: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: pricing?.currency ?? 'USD' }).format(value)
  const unavailable = !variant?.availableForSale
  const openBag = () => window.dispatchEvent(new Event('motion:cart-open'))

  useEffect(() => {
    const button = buttonRef.current
    if (!button) return
    // Only show the mobile shortcut after the shopper reaches the purchase controls.
    const observer = new IntersectionObserver(([entry]) => {
      setShowSticky(!entry.isIntersecting && entry.boundingClientRect.top < 90)
    }, { threshold: 0, rootMargin: '-90px 0px 0px' })
    observer.observe(button)
    return () => observer.disconnect()
  }, [variant])

  async function checkout() {
    if (reviewBag) { openBag(); return }
    if (!variant || unavailable || inFlight.current) return
    inFlight.current = true
    setLoading(true)
    setError('')
    try {
      const result = await prepareCapsuleOrder(readCartId(), variant, quantity, isSub ? sellingPlan ?? null : null)
      rememberCart(result.cart)
      // Attribution and tracking are optional. Neither can interrupt the purchase.
      void tagCartWithAffiliate(result.cart.id).catch(() => {})
      const item = { name: 'MOTION Performance Capsules', id: variant.id, price: perBottle, quantity, value: total }
      for (const track of [
        () => klAddedCartItems(result.cart, [{ merchandiseId: variant.id, quantity, ...(isSub && sellingPlan ? { sellingPlanId: sellingPlan.id } : {}) }]),
        () => fbAddToCart(item),
        () => snapAddCart({ price: total, itemIds: [variant.id], category: 'capsules', numberItems: quantity }),
        () => trackCommerce('add_to_cart', { currency: pricing?.currency ?? 'USD', value: total, items: [{ item_id: variant.id, item_name: item.name, price: perBottle, quantity }] }),
      ]) { try { track() } catch { /* Optional analytics. */ } }
      if (!result.offerApplied) {
        setReviewBag(true)
        setError('Your capsules are in your bag, but an offer could not be combined or verified. Review your discounts and total before continuing.')
        openBag()
        return
      }
      // Keep the prepared cart available if the browser prevents navigation.
      setReviewBag(true)
      openCart(result.cart)
    } catch (error) {
      setError(error instanceof StockUnavailableError ? 'Capsules are sold out. Your existing bag has been kept.' : 'We could not confirm checkout. Please try again or contact the team. Your existing bag has been kept.')
    } finally {
      inFlight.current = false
      setLoading(false)
    }
  }

  if (!variant || !pricing) return <div id="capsule-purchase" className={styles.availability}>
    <h3>Check availability.</h3><p>Capsules are not available to order online right now. Contact the team for help.</p>
    <a className={styles.textLink} href="mailto:info@motionbrand.com?subject=MOTION%20capsules%20availability">Email the team</a>
  </div>

  const label = unavailable ? 'Sold out' : loading ? 'Adding to cart…' : reviewBag ? 'Review your bag' : `Add to cart · ${money(total)}`
  return (
    <div id="capsule-purchase" className={styles.buyBox}>
      <div className={styles.price} aria-live="polite" aria-atomic="true"><div><strong>{money(total)}</strong><span>/{isSub ? 'first order' : quantity === 1 ? 'bottle' : 'order'}</span>{isSub && <del>{money(regularTotal)}</del>}</div><p>{quantity} {quantity === 1 ? 'bottle' : 'bottles'} · {quantity * 150} capsules{isSub && <> · then {money(renewal)}/month</>}</p></div>
      <fieldset className={styles.field} disabled={loading || reviewBag}>
        <legend>Your delivery</legend>
        <div className={styles.planOptions}>
          {hasSubscription && <button type="button" aria-pressed={isSub} onClick={() => setPlan('sub')}><span className={styles.radio} aria-hidden="true" /><span><strong>Subscribe &amp; save</strong><small>Monthly delivery</small></span>{pricing.regular > (pricing.subscription ?? pricing.regular) && <span className={styles.savings}>Save {Math.round((1 - (pricing.subscription ?? pricing.regular) / pricing.regular) * 100)}%</span>}</button>}
          <button type="button" aria-pressed={!isSub} onClick={() => setPlan('once')}><span className={styles.radio} aria-hidden="true" /><span><strong>One-time</strong><small>No subscription</small></span></button>
        </div>
      </fieldset>
      <div className={styles.orderOptions}>
        <fieldset className={styles.field} disabled={loading || reviewBag}><legend>Bottles per delivery</legend><div className={styles.quantities}>
          {[1, 2, 3].map(value => <button type="button" key={value} aria-pressed={quantity === value} aria-label={`${value} ${value === 1 ? 'bottle' : 'bottles'}`} onClick={() => setQuantity(value)}>{value}</button>)}
        </div></fieldset>
        <p>{quantity * 30} servings<br /><span>{money(perBottle)} per bottle</span></p>
      </div>
      {isSub && <div className={styles.firstOffer}><p><strong>Extra 40% off your first order.</strong><span>Code {CAPSULE_FIRST_ORDER_CODE} added at checkout for eligible first-time subscriptions.</span></p></div>}
      <button ref={buttonRef} type="button" className={styles.checkoutButton} onClick={checkout} disabled={loading || unavailable} aria-busy={loading}><span>{label}</span></button>
      <p className={styles.renewal}>{isSub ? <>Then <strong>{money(renewal)} every month</strong> until canceled. Skip or cancel anytime.</> : 'One payment. No recurring charges.'} Shipping and taxes at checkout.</p>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <div className={styles.orderHelp}><span>Secure Shopify checkout</span><a href="https://shop.motionpouches.com/policies/shipping-policy">Shipping</a><a href="https://shop.motionpouches.com/policies/refund-policy">Returns</a><a href="/support">Help</a></div>
      <ProductGiveawayNote product="Capsules" compact />
      {showSticky && <div className={styles.stickyCheckout}>
        <div><strong>{money(total)}</strong><span>{quantity} {quantity === 1 ? 'bottle' : 'bottles'} · {isSub ? 'first order' : 'one-time'}</span></div>
        <button type="button" onClick={checkout} disabled={loading || unavailable} aria-busy={loading}>{loading ? 'Preparing…' : reviewBag ? 'Review bag' : unavailable ? 'Sold out' : 'Check out'}</button>
        <p>{isSub ? `Then ${money(renewal)}/month until canceled. Cancel anytime.` : 'One payment. No subscription.'}</p>
      </div>}
    </div>
  )
}
