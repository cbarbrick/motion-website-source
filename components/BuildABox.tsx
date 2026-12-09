'use client'

import { useState, useMemo, useCallback, useRef, useEffect, useEffectEvent, type ReactNode } from 'react'
import type { Cart, CartLine, ProductVariant, SellingPlan } from '@/lib/types'
import { createCart, addToCart, applyDiscountCodes, StockUnavailableError } from '@/lib/shopify'
import { useVariantAvailability } from '@/lib/use-variant-availability'
import { readCartId, rememberCart, openCart } from '@/lib/cart-session'
import { tagCartWithAffiliate } from '@/lib/affiliate-ref'
import { subPricingForPack, onceePerCan, onceVolumeCode } from '@/lib/buybox-v2'
import { onceSalePerCan, subscriptionSalePerCan } from '@/lib/black-friday-offer'

import { useCampaign } from './CampaignClock'
import { subscriptionEntries, SUBSCRIPTION_ENTRIES_PER_DOLLAR } from '@/lib/campaign'
import { showToast } from './Toast'
import { klAddedCartItems } from '@/lib/klaviyo'
import { trackCommerce } from '@/lib/commerce-events'
import { fbTrack } from '@/lib/meta-pixel'
import { snapAddCart } from '@/lib/snap-pixel'
import ShopPurchaseControls, { type PurchaseControlsProps } from './ShopPurchaseControls'
import type { ReferralOffer } from './FirstBoxOffer'
import { bundleExperimentAttributes, type BundleVariant } from '@/lib/bundle-experiment'
import { trackShopEvent } from '@/lib/cro-analytics'
import { emptyShopBox, resizeShopBox, validSavedShopSelection } from '@/lib/shop-selection'
import { RETURN_POLICY_SHORT, RETURN_POLICY_URL } from '@/lib/return-policy'

// `label` is the real flavor value (used to match the Shopify variant + as the box key); `short`
// is the compact display name shown in the UI (e.g. "Blue Raz" instead of "Blue Raspberry").
const FLAVORS: { label: string; short: string; color: string; img: string; soldOut?: boolean }[] = [
  { label: 'Blue Raspberry', short: 'Blue Raz', color: '#00befe', img: '/bluerasp-pouch-v3.png' },
  { label: 'Mint', short: 'Mint', color: '#7dc7a4', img: '/mint-pouch-v3.png' },
  { label: 'Mango', short: 'Mango', color: '#f5b727', img: '/mango-pouch-v3.png' },
]
const LABELS = FLAVORS.map(f => f.label)
// Flavors a customer can actually buy right now (excludes anything marked soldOut).
const soldOut = (label: string) => !!FLAVORS.find(f => f.label === label)?.soldOut
const AVAILABLE = ['Mint', 'Mango', 'Blue Raspberry'].filter(l => !soldOut(l))

const PACKS = [1, 2, 3, 5]
// Existing five-can pricing also applies to larger boxes. Inventory is checked by Shopify.
const MAX_CANS = 2_147_483_647 // Shopify GraphQL Int bound, not a 20-can merchandising cap.

const round2 = (n: number) => parseFloat(n.toFixed(2))
const fmt = (n: number) => `$${n.toFixed(2)}`

// Variants use one "Flavor" option combining flavor + pack, e.g. "Mint - 1 Can".
function findVariant(variants: ProductVariant[] | undefined, flavor: string, pack: number) {
  if (!variants?.length) return null
  return variants.find(v =>
    v.selectedOptions.some(o => {
      const val = o.value.toLowerCase()
      return val.includes(flavor.toLowerCase()) && val.includes(`${pack} can`)
    })
  ) ?? null
}

// Start the box PRE-FILLED to the pack minimum (even split across flavors, round-robin) so the
// CTA is ready immediately and there's no empty-builder friction. Customer can still adjust.
function filledBox(pack: number, available = AVAILABLE): Record<string, number> {
  const box: Record<string, number> = { 'Blue Raspberry': 0, 'Mint': 0, 'Mango': 0 }
  // Only pre-fill available (not sold-out) flavors so a sold-out flavor never lands in the box.
  const pool = available
  if (!pool.length) return box
  for (let i = 0; i < pack; i++) box[pool[i % pool.length]] += 1
  return box
}

interface Props {
  variants?: ProductVariant[]
  initialPlan?: 'sub' | 'once'
  initialMix?: boolean
  renderControls?: (props: PurchaseControlsProps) => ReactNode
  sellingPlan?: SellingPlan | null
  initialFlavor?: string
  initialNow?: number
  initialPack?: number
  initialSelectionError?: string
  rememberSelection?: boolean
  bundleVariant?: BundleVariant
  referralOffer?: ReferralOffer
  entryExplanationInDetails?: boolean
  presentation?: 'shop'
  onCartReady?: (cart: Cart) => void
  onFlavorChange?: (flavor: string) => void
  sticky?: boolean // render a sticky mobile add-to-cart bar (main product page)
}

export default function BuildABox({ variants: initialVariants, initialFlavor, initialNow = 0, sticky, presentation, onFlavorChange, onCartReady, initialPack = 3, initialPlan = 'sub', initialMix = false, initialSelectionError, rememberSelection = false, renderControls, bundleVariant, referralOffer, entryExplanationInDetails }: Props) {
  const variants = useVariantAvailability(initialVariants)
  const { now: campaignNow, live: GIVEAWAY_ON } = useCampaign(initialNow)
  const availableForBox = useMemo(() => variants?.length ? AVAILABLE.filter(label => findVariant(variants, label, 1)?.availableForSale) : AVAILABLE, [variants])
  const [pack, setPack] = useState(initialPack)
  const [plan, setPlan] = useState<'sub' | 'once'>(initialPlan)
  const [flavor, setFlavor] = useState(
    initialFlavor && LABELS.includes(initialFlavor) ? initialFlavor : availableForBox[0] ?? 'Mint'
  )
  const [box, setBox] = useState<Record<string, number>>(() =>
    initialSelectionError || (initialFlavor && !availableForBox.includes(initialFlavor)) ? emptyShopBox()
      : !initialMix && initialFlavor ? { ...emptyShopBox(), [flavor]: initialPack } : filledBox(initialPack, availableForBox)
  )
  const selectedFlavors = LABELS.filter(label => box[label] > 0)
  const mixed = selectedFlavors.length > 1
  const singleFlavor = selectedFlavors[0] ?? flavor
  const [loading, setLoading] = useState(false)
  const [cartError, setCartError] = useState(initialSelectionError ?? '')
  const [selectionRestored, setSelectionRestored] = useState(!rememberSelection)
  const adding = useRef(false)
  const isSub = plan === 'sub'
  const isBox = pack > 1

  // Boxes of five or more can grow; smaller presets retain their selected size.
  const maxCans = pack >= 5 ? MAX_CANS : pack
  const boxCount = box['Blue Raspberry'] + box['Mint'] + box['Mango']
  // Price on the actual can count once the minimum is met; before that, fall back to the
  // pack baseline so the preview price is stable while the box is still being built.
  const count = isBox ? Math.max(boxCount, pack) : 1
  const boxReady = isBox ? boxCount >= pack : boxCount === 1 && availableForBox.includes(flavor)

  useEffect(() => {
    if (!rememberSelection) return
    const saved = window.history.state?.motionShopSelection
    if (saved?.url === window.location.pathname + window.location.search && validSavedShopSelection(saved)) {
      // Restore this history entry after hydration; never read or replace the cart.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPack(saved.pack)
      setPlan(saved.plan)
      setFlavor(saved.flavor)
      setBox(Object.fromEntries(LABELS.map(f => [f, availableForBox.includes(f) ? saved.box[f] : 0])))
      onFlavorChange?.(saved.flavor)
    }
    setSelectionRestored(true)
  }, [rememberSelection, availableForBox, onFlavorChange])

  useEffect(() => {
    if (!rememberSelection || !selectionRestored) return
    const url = window.location.pathname + window.location.search
    window.history.replaceState({ ...window.history.state, motionShopSelection: { url, pack, plan, flavor, box } }, '')
  }, [rememberSelection, selectionRestored, pack, plan, flavor, box])

  // Price growing one-time boxes by their actual can count. Shopify's automatic
  // 10/20-can discounts take precedence over the smaller ONCEVOL/ONCEVOL5 tiers.
  const oncePerCan = onceSalePerCan(count, onceePerCan(count), campaignNow || undefined)
  const onceTotal = round2(count * oncePerCan)        // one-time total
  // Subscriptions (v2.2): priced by the Recharge dynamic-pricing plan (Plan A for 2/3-can, Plan B
  // for 5-can). The automatic first-box discount is independent of the renewal plan.
  // Per-can values come from the plan config so the tiles match what Recharge charges.
  const subPricing = subPricingForPack(count)
  const allocation = variants?.find(v => v.availableForSale)?.sellingPlanAllocations?.nodes.find(a => a.sellingPlan.id === subPricing.planId)
  const planFirst = Number(allocation?.priceAdjustments[0]?.price.amount ?? subPricing.firstPerCan)
  const planRenewal = Number(allocation?.priceAdjustments.at(-1)?.price.amount ?? subPricing.memberPerCan)
  const firstPerCan = subscriptionSalePerCan(count, planFirst, campaignNow || undefined)       // subscription first box, per can
  const firstTotal = round2(count * firstPerCan)   // subscription first box total
  const subPerCan = planRenewal        // monthly member price, per can
  const subTotal = round2(count * subPerCan)       // monthly member total
  // The headline/CTA shows what they pay now: the first box for subs, the order total for one-time.
  const total = isSub ? firstTotal : onceTotal
  const perCan = round2(total / count)

  // Subscription-handling fee removed — the subscription discount (via the Recharge selling plan)
  // now carries the pricing. These "D" values are thin aliases so the display JSX is untouched;
  // they equal the base totals now (no fee added).
  const subTotalD = subTotal
  const totalD = total
  const perCanD = perCan
  const subPerCanD = round2(subTotalD / count)

  const syncImage = useCallback((f: string) => {
    window.dispatchEvent(new CustomEvent('motion:flavor-changed', { detail: f }))
    onFlavorChange?.(f)
  }, [onFlavorChange])

  const choosePack = (p: number) => {
    trackShopEvent('select_bundle', { cans: p, delivery: isSub ? 'subscription' : 'one_time', ...(bundleVariant ? { experiment_variant: bundleVariant } : {}) })
    setPack(p)
    const requestedFlavor = mixed ? flavor : singleFlavor
    const nextFlavor = requestedFlavor
    setFlavor(nextFlavor)
    setBox(rememberSelection ? resizeShopBox(box, p) : p === 1 || (presentation && !mixed) ? { ...emptyShopBox(), [nextFlavor]: p } : filledBox(p, availableForBox))
  }

  // Subscriptions: 2/3/5 cans (no 1-can sub). One-time: 1/3/5 cans (no 2-can one-time — it's a
  // subscription-only tier).
  const availablePacks = isSub ? PACKS.filter(p => p !== 1) : PACKS
  const doSelectPlan = (next: 'sub' | 'once') => {
    trackShopEvent('select_delivery', { delivery: next })
    setPlan(next)
    if (next === 'sub' && pack === 1) choosePack(3)  // 1-can can't be a subscription — restore a complete 3-can box
    // (2-can is available for both one-time and subscription in v2.2)
  }
  // Warn once before switching to one-time — one-time purchases need an existing or same-cart subscription for estimated entries.
  const [oncePrompt, setOncePrompt] = useState(false)
  const [onceConfirmed, setOnceConfirmed] = useState(false)
  const selectPlan = (next: 'sub' | 'once') => {
    if (presentation !== 'shop' && next === 'once' && !onceConfirmed && GIVEAWAY_ON) { setOncePrompt(true); return } // no "won't enter" warning when the giveaway is off
    doSelectPlan(next)
  }
  const confirmOnce = () => { setOnceConfirmed(true); setOncePrompt(false); doSelectPlan('once') }

  const chooseSubscriptionFromCart = useEffectEvent((event: Event) => {
    const target = document.getElementById('choose-flavors')
    if (!target) return
    event.preventDefault()
    doSelectPlan('sub')
  })
  useEffect(() => {
    if (presentation !== 'shop') return
    const onChooseSubscription = (event: Event) => chooseSubscriptionFromCart(event)
    window.addEventListener('motion:choose-subscription', onChooseSubscription)
    return () => window.removeEventListener('motion:choose-subscription', onChooseSubscription)
  }, [presentation])

  const step = (f: string, d: number) => {
    if (!Number.isSafeInteger(d) || (d > 0 && !availableForBox.includes(f))) return
    setBox(prev => {
      const t = prev['Blue Raspberry'] + prev['Mint'] + prev['Mango']
      const nextVal = prev[f] + d
      if (!Number.isSafeInteger(nextVal) || nextVal < 0) return prev
      if (!Number.isSafeInteger(t + d) || t + d > maxCans) return prev
      return { ...prev, [f]: nextVal }
    })
    if (d > 0) {
      setCartError('')
      if (presentation) setFlavor(f)
      syncImage(f)
    }
  }

  const handleAddToCart = useCallback(async () => {
    if (adding.current) return
    setCartError('')
    const subPlanId = subPricingForPack(count).planId
    let lines: CartLine[] = []
    if (isBox) {
      if (boxCount < pack) return
      if (LABELS.some(f => box[f] > 0 && !availableForBox.includes(f))) {
        setCartError('One of these flavors is unavailable. Please update your box.'); return
      }
      lines = LABELS.filter(f => box[f] > 0 && availableForBox.includes(f)).map(f => {
        const id = findVariant(variants, f, 1)?.id
        return id ? { merchandiseId: id, quantity: box[f], ...(isSub ? { sellingPlanId: subPlanId } : {}) } : null
      }).filter(Boolean) as { merchandiseId: string; quantity: number; sellingPlanId?: string }[]
    } else {
      if (!availableForBox.includes(flavor)) { showToast('That flavor is sold out right now.'); return }
      const id = findVariant(variants, flavor, 1)?.id
      if (id) lines = [{ merchandiseId: id, quantity: 1, ...(isSub ? { sellingPlanId: subPlanId } : {}) }]
    }
    if (!lines.length) { showToast('Checkout is not connected for this storefront yet.'); return }
    if (lines.reduce((sum, line) => sum + line.quantity, 0) !== count || lines.some(line => !variants?.find(v => v.id === line.merchandiseId)?.availableForSale)) {
      setCartError('One of these flavors is unavailable. Please update your box.');
      showToast('One of these flavors is unavailable. Please update your box.'); return
    }

    const experimentAttributes = bundleExperimentAttributes()
    if (experimentAttributes.length) lines = lines.map(line => ({ ...line, attributes: experimentAttributes }))
    adding.current = true
    setLoading(true)
    try {
      let cart
      const storedId = readCartId()
      if (storedId) cart = await addToCart(storedId, lines)
      else cart = await createCart(lines)

      // Subscriptions retain their existing selling-plan prices. One-time boxes
      // keep the smaller volume code as a fallback; Shopify automatically picks
      // the better one-time-only discount when the cart reaches 10 or 20 cans.
      const codes: string[] = []
      if (!isSub) { const c = onceVolumeCode(count); if (c) codes.push(c) }
      if (codes.length) { try { cart = await applyDiscountCodes(cart.id, codes) } catch { /* keep cart if codes fail */ } }
      void tagCartWithAffiliate(cart.id).catch(() => {}) // optional attribution must not delay checkout

      rememberCart(cart)
      try {
        klAddedCartItems(cart, lines)
        fbTrack('AddToCart', {
          content_type: 'product', currency: 'USD', value: totalD,
          content_ids: lines.map(line => line.merchandiseId),
          contents: lines.map(line => ({ id: line.merchandiseId, quantity: line.quantity, item_price: perCanD })),
        })
        snapAddCart({ price: totalD, itemIds: lines.map(line => line.merchandiseId), category: 'pouches', numberItems: count })
      } catch { /* Optional tracking must never interrupt checkout. */ }
      trackCommerce('add_to_cart', {
        currency: cart.cost.totalAmount.currencyCode, value: totalD,
        items: lines.map(line => ({ item_id: line.merchandiseId, item_name: 'MOTION Performance Pouches',
          item_variant: variants?.find(v => v.id === line.merchandiseId)?.title,
          item_category: 'pouches', price: perCanD, quantity: line.quantity })),
      })
      if (onCartReady) onCartReady(cart)
      else {
        showToast('Added to cart')
        openCart(cart)
      }
    } catch (error) {
      const message = error instanceof StockUnavailableError ? 'A selected flavor is sold out. Update your mix to continue.' : 'We couldn’t confirm your checkout. Please try again. Your flavor choices are saved here.'
      setCartError(message)
      showToast(message)
    } finally {
      adding.current = false
      setLoading(false)
    }
  }, [isBox, isSub, pack, box, boxCount, count, flavor, variants, totalD, perCanD, onCartReady, availableForBox])

  if (presentation === 'shop') {
    const unavailable = FLAVORS.filter(f => f.soldOut || (variants?.length && !findVariant(variants, f.label, 1)?.availableForSale)).map(f => f.label)
    const controlProps: PurchaseControlsProps = {
      bundleVariant, referralOffer, entryExplanationInDetails,
      flavor: mixed ? flavor : singleFlavor, mixed, pack, isSub, box,
      boxCount, maxCans, count, boxReady,
      total: totalD, perCan: perCanD, renewal: subTotalD, renewalPerCan: subPerCanD,
      loading, connected: !!variants?.length, selectionReady: selectionRestored, unavailable,
      live: GIVEAWAY_ON, campaignNow, error: cartError,
      selectFlavor: next => {
        if (!availableForBox.includes(next)) return;
        setCartError('');
        setFlavor(next);
        setBox({ 'Blue Raspberry': 0, Mint: 0, Mango: 0, [next]: Math.max(pack, boxCount) });
        syncImage(next);
      },
      selectVariety: () => { setCartError(''); setBox(filledBox(Math.max(pack, boxCount), availableForBox)); syncImage(availableForBox[0] ?? flavor); },
      selectPlan, choosePack, step, add: () => { void handleAddToCart() },
    }
    // The render prop receives callbacks, never the adding ref; callbacks run only on clicks.
    // eslint-disable-next-line react-hooks/refs
    return renderControls ? renderControls(controlProps) : <ShopPurchaseControls {...controlProps} />
  }


  return (
    <>
      {/* PLAN */}
      <div className="field-label">1 &middot; Choose your plan</div>
      <div className="plans">
        <button type="button" className="plan" aria-pressed={isSub} onClick={() => selectPlan('sub')}>
          {GIVEAWAY_ON && <span className="save-badge">{SUBSCRIPTION_ENTRIES_PER_DOLLAR} Urus entries per $1</span>}
          <span className="pl"><span className="radio" /><span>
            <span className="name">Subscribe &amp; Save</span>
            <span className="desc">Delivered monthly &middot; cancel anytime</span>
          </span></span>
          <span className="price">
            <span className="now">{fmt(subPerCanD)}/can</span>
            <span className="sub-tot">{fmt(subTotalD)}/mo</span>
          </span>
        </button>
        <button type="button" className="plan" aria-pressed={!isSub} onClick={() => selectPlan('once')}>
          {GIVEAWAY_ON && <span className="once-badge">Urus entries don&rsquo;t count</span>}
          <span className="pl"><span className="radio" /><span>
            <span className="name">One-time purchase</span>
            <span className="desc">No commitment</span>
          </span></span>
          <span className="price">
            <span className="now">{fmt(oncePerCan)}/can</span>
            <span className="sub-tot">{fmt(onceTotal)} total</span>
          </span>
        </button>
      </div>

      {/* PACK SIZE */}
      <div className="field-label">2 &middot; How many cans</div>
      <div className="chips chips-qty">
        {availablePacks.map(p => {
          const ea = isSub ? subscriptionSalePerCan(p, subPricingForPack(p).firstPerCan, campaignNow || undefined) : onceSalePerCan(p, onceePerCan(p), campaignNow || undefined)
          const badge = p === 3 ? 'Popular' : p === 5 ? 'Best value' : null
          return (
            <button key={p} className="chip" aria-pressed={pack === p} onClick={() => choosePack(p)}>
              {badge && <span className="qty-badge">{badge}</span>}
              <span className="chip-l1">{p} can{p > 1 ? 's' : ''}</span>
              <span className="chip-l2">{fmt(ea)}/ea</span>
            </button>
          )
        })}
      </div>

      {/* FLAVOR (single can) or BUILD-A-BOX (3/5) */}
      {!isBox ? (
        <>
          <div className="field-label">3 &middot; Choose your flavor</div>
          <div className="chips">
            {FLAVORS.map(f => (
              <button key={f.label} className={`chip${f.soldOut ? ' chip-sold' : ''}`} aria-pressed={flavor === f.label}
                disabled={f.soldOut} aria-disabled={f.soldOut}
                onClick={() => { if (f.soldOut) return; setFlavor(f.label); syncImage(f.label) }}>
                <span className="sw" style={{ background: f.color }} />
                {f.short}
                {f.soldOut && <span className="sold-tag">Sold out — restocking</span>}
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="field-label">3 &middot; Build your box: mix any flavors</div>
          <div className="box-progress">
            <span>{boxCount < pack ? `Build your box · ${boxCount} of ${pack}` : `Your box · ${boxCount} cans`}</span>
            <span>{
              boxCount < pack
                ? `${pack - boxCount} to go`
                : boxCount < maxCans
                  ? '✓ ready · add more cans'
                  : '✓ ready'
            }</span>
          </div>
          <div className="box-bar"><div className="box-bar-fill" style={{ width: `${Math.min(boxCount / pack, 1) * 100}%` }} /></div>
          {/* Compact flavor chips with +/- steppers (replaces the tall box rows) */}
          <div className="flavor-build">
            {FLAVORS.map(f => (
              <div key={f.label} className={`fbuild${box[f.label] > 0 ? ' active' : ''}${f.soldOut ? ' fbuild-sold' : ''}`}>
                <span className="fbuild-top">
                  <span className="sw" style={{ background: f.color }} />
                  <span className="fbuild-name">{f.short}</span>
                </span>
                {f.soldOut ? (
                  <span className="sold-tag">Sold out — restocking</span>
                ) : (
                  <span className="fbuild-qty">
                    <button onClick={() => step(f.label, -1)} disabled={box[f.label] <= 0} aria-label={`Remove ${f.label}`}>&ndash;</button>
                    <span className="fbuild-cnt">{box[f.label]}</span>
                    <button onClick={() => step(f.label, 1)} disabled={boxCount >= maxCans} aria-label={`Add ${f.label}`}>+</button>
                  </span>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      <div className="buy-total">
        <div>
          <div className="t">{fmt(totalD)}</div>
          <div className="per">
            <span>{fmt(perCanD)} / can</span>
            {isSub && <> &nbsp;&middot;&nbsp; <s>{fmt(onceTotal)}</s></>}
          </div>
        </div>
        {isSub && <div className="per" style={{ textAlign: 'right', color: 'var(--accent, var(--cyan))', fontWeight: 700 }}>50% off first box, applied automatically</div>}
      </div>

      {isSub && <div className="renew">then {fmt(subTotalD)} / mo ({fmt(subPerCanD)}/can) &middot; delivered monthly &middot; skip or cancel anytime</div>}

      <button className="btn btn-primary btn-lg" onClick={() => handleAddToCart()} disabled={loading || !boxReady || !variants?.length} style={{ width: '100%' }}>
        {!variants?.length ? 'Checkout coming soon' : loading ? 'Adding…' : !boxReady ? `Pick ${pack - boxCount} more can${pack - boxCount > 1 ? 's' : ''}` : `Add to cart: ${fmt(totalD)}`}
      </button>

      {isSub && (
        <>
          <div className="sub-marquee" aria-hidden="true">
            <div className="sub-marquee-track">
              <span className="sub-marquee-item">Recurring subscription &middot; you&rsquo;ll be charged <b>{fmt(subTotalD)}/mo</b> ({fmt(subPerCanD)}/can) until you cancel &middot; cancel anytime, no fees</span>
              <span className="sub-marquee-item">Recurring subscription &middot; you&rsquo;ll be charged <b>{fmt(subTotalD)}/mo</b> ({fmt(subPerCanD)}/can) until you cancel &middot; cancel anytime, no fees</span>
            </div>
          </div>
          <span className="sr-only">Recurring subscription. You&rsquo;ll be charged {fmt(subTotalD)} per month ({fmt(subPerCanD)} per can) until you cancel. Cancel anytime, no fees.</span>
        </>
      )}

      {isSub && GIVEAWAY_ON && <div className="mc-sub-entry-note"><strong>{subscriptionEntries(totalD, new Date(campaignNow)).toLocaleString()} estimated entries</strong><br />Based on eligible subscription spend before tax and shipping. Complete the <a href="/win">entry checklist</a>. No purchase necessary; <a href="/win/rules#mail">free mail-in entry</a>.</div>}

      <div className="pay">
        <b>Secure checkout</b> &middot; Visa &middot; Mastercard &middot; Amex &middot; Apple&nbsp;Pay &middot; Shop&nbsp;Pay
      </div>
      <div className="reassure">
        <span><i className="dot" /> <a href={RETURN_POLICY_URL}>{RETURN_POLICY_SHORT}</a></span>
        <span><i className="dot" /> Ships in 1&ndash;2 business days</span>
      </div>

      {/* Sticky mobile add-to-cart bar (main product page). Shown only on mobile via CSS. */}
      {sticky && (
        <div className="sticky-buy">
          <div className="p">
            <small>{isSub ? 'First box' : 'One-time'} &middot; {pack} can{pack > 1 ? 's' : ''}</small>
            <span>{fmt(totalD)}</span>
          </div>
          <button className="btn btn-primary" onClick={() => handleAddToCart()} disabled={loading || !boxReady || !variants?.length}>
            {!variants?.length ? 'Checkout coming soon' : loading ? 'Adding…' : !boxReady ? `Pick ${pack - boxCount} more` : 'Add to cart'}
          </button>
        </div>
      )}

      {/* One-time warning — one-time purchases need an existing or same-cart subscription for estimated entries. */}
      {oncePrompt && (
        <div className="once-warn" role="dialog" aria-modal="true" aria-labelledby="once-warn-h" onClick={() => setOncePrompt(false)}>
          <div className="once-warn-card" onClick={(e) => e.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="once-warn-img" src="/images/giveaway/urus-cutout.png" alt="Lamborghini Urus" />
            <div className="once-warn-body">
              <div className="once-warn-eyebrow">Urus Giveaway</div>
              <h3 id="once-warn-h">Already subscribed? Your one-time purchases can count.</h3>
              <p>A <b>subscription</b> earns purchase entries toward the custom $240,000 Lamborghini Urus: <b>{SUBSCRIPTION_ENTRIES_PER_DOLLAR} entries per whole $1 of eligible spend</b>. Products bought with or after a paid subscription, including one-time pouches, contribute to estimated entries. Use your subscription email. <a href="/win">Review all giveaway rules and requirements for entries to count</a>.</p>
              <div className="once-warn-actions">
                <button type="button" className="once-warn-stay" onClick={() => setOncePrompt(false)}>No, enter me in the giveaway</button>
                <button type="button" className="once-warn-go" onClick={confirmOnce}>Continue with one-time</button>
              </div>
            </div>
          </div>
        </div>
      )}


    </>
  )
}
