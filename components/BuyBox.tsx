'use client'

import { useState, useCallback } from 'react'
import type { ProductVariant, SellingPlan } from '@/lib/types'
import { createCart, addToCart, applyDiscountCodes } from '@/lib/shopify'
import { tagCartWithAffiliate } from '@/lib/affiliate-ref'
import { showToast } from './Toast'
import { klAddedCartItems } from '@/lib/klaviyo'
import { fbAddToCart } from '@/lib/meta-pixel'
import { snapAddCart } from '@/lib/snap-pixel'
import { RETURN_POLICY_SHORT, RETURN_POLICY_URL } from '@/lib/return-policy'

// Single-flavor packs are built from the 1-Can variant (the store no longer has 3/5-Can
// pack variants), so the homepage adds quantity = pack of the chosen flavor's 1-Can and
// uses the same discount codes as the shop's build-a-box to match its pricing exactly.
// BOX_CODE contains the pack discount. `rate` is the discount fraction.
const BOX_CODE: Record<number, { code: string; rate: number }> = {
  3: { code: 'MIXBOX3', rate: 0.07 },
  5: { code: 'MIXBOX5', rate: 0.13 },
}

const FLAVORS = [
  { label: 'Blue Raspberry', short: 'Blue Raz', color: '#00befe' },
  { label: 'Mint', short: 'Mint', color: '#7dc7a4' },
  { label: 'Mango', short: 'Mango', color: '#f5b727' },
]

// Pack sizes are real Shopify variants (e.g. "Blue Raspberry - 5 Cans") with their
// own prices, so the volume discount is baked into the variant price — no discount
// app or stacking needed. The "How many cans" buttons pick the matching variant.
const PACKS = [1, 3, 5]

// Shown only if the live Shopify fetch fails; otherwise the 1-Can price comes from Shopify.
const FALLBACK_PRICE: Record<number, number> = { 1: 14.99, 3: 41.97, 5: 64.95 }

const VALID_FLAVORS = ['Blue Raspberry', 'Mint', 'Mango']

const round2 = (n: number) => parseFloat(n.toFixed(2))

// The store uses a single "Flavor" option whose values combine flavor + pack, e.g.
// "Blue Raspberry - 5 Cans". Match on both the flavor name and the can count.
function findVariant(variants: ProductVariant[] | undefined, flavor: string, pack: number) {
  if (!variants?.length) return null
  return variants.find(v =>
    v.selectedOptions.some(o => {
      const val = o.value.toLowerCase()
      return val.includes(flavor.toLowerCase()) && val.includes(`${pack} can`)
    })
  ) ?? null
}

function fmt(n: number) {
  return `$${n.toFixed(2)}`
}

interface BuyBoxProps {
  variants?: ProductVariant[]
  sellingPlan?: SellingPlan | null
  variant?: 'home' | 'shop'
  initialFlavor?: string
}

export default function BuyBox({ variants, sellingPlan, variant = 'home', initialFlavor }: BuyBoxProps) {
  const [flavor, setFlavor] = useState(
    initialFlavor && VALID_FLAVORS.includes(initialFlavor) ? initialFlavor : 'Blue Raspberry'
  )
  const [plan, setPlan] = useState<'sub' | 'once'>('sub')
  const [pack, setPack] = useState(3)
  const [loading, setLoading] = useState(false)

  const isSub = plan === 'sub'

  // Subscriptions must be 3 or 5 cans (no 1-can subscription); one-time can be any size.
  const availablePacks = isSub ? PACKS.filter(p => p !== 1) : PACKS
  const selectPlan = (next: 'sub' | 'once') => {
    setPlan(next)
    if (next === 'sub' && pack === 1) setPack(3) // 1-can can't be a subscription — bump to the smallest box
  }

  // Subscription discount comes from the Recharge selling plan (17%). The fallback is only used if
  // the plan fails to load — keep it in sync with the actual Recharge selling-plan discount.
  const planPct = sellingPlan?.priceAdjustments?.[0]?.adjustmentValue?.adjustmentPercentage ?? 30
  const SUB_RATE = 1 - planPct / 100

  // The chosen flavor's 1-Can price (all flavors share it); packs are built from it.
  const canPrice = () => {
    const v = findVariant(variants, flavor, 1)
    return v ? parseFloat(v.price.amount) : FALLBACK_PRICE[1]
  }

  // Mirror Shopify's rounding: the subscription line is rounded to the cent, then a code
  // discount is FLOORED per unit. Building from the 1-Can price + real discount rates
  // makes the preview equal checkout to the penny (same model as the build-a-box).
  const subCentsOf = (t: number) => Math.round(t * SUB_RATE * 100)
  const afterRate = (cents: number, rate: number) => (cents - Math.floor(cents * rate)) / 100

  const canOnceCents = Math.round(canPrice() * 100)
  const canSubCents = subCentsOf(canPrice())
  const mixRate = BOX_CODE[pack]?.rate ?? 0

  const oncePerCan = afterRate(canOnceCents, mixRate)   // one-time, per can
  const subPerCan = afterRate(canSubCents, mixRate)     // renewal, per can
  const onceTotal = round2(pack * oncePerCan)
  const subTotal = round2(pack * subPerCan)

  // Subscriptions no longer get a discounted first box — the first charge is the normal
  // renewal price (30% + volume). One-time first orders get 40% off via code STEVE at checkout.
  const total = isSub ? subTotal : onceTotal
  const displayPerCan = round2(total / pack)

  // Subscription-handling fee removed — the subscription discount (via the Recharge selling plan)
  // now carries the pricing. These "D" values are kept as thin aliases so the display JSX below is
  // untouched; they simply equal the base totals now (no fee added).
  const subTotalD = subTotal
  const totalD = total
  const displayPerCanD = displayPerCan
  const subPerCanD = round2(subTotalD / pack)

  const handleAddToCart = useCallback(async () => {
    // Build the pack from the chosen flavor's 1-Can variant (quantity = pack).
    const canId = findVariant(variants, flavor, 1)?.id
    if (!canId) {
      showToast('Product not available. Check back soon.')
      return
    }
    setLoading(true)
    try {
      const lines = [{
        merchandiseId: canId,
        quantity: pack,
        ...(isSub && sellingPlan ? { sellingPlanId: sellingPlan.id } : {}),
      }]
      let cart
      const storedId = localStorage.getItem('motion_cart_id')
      if (storedId) {
        cart = await addToCart(storedId, lines)
      } else {
        cart = await createCart(lines)
        localStorage.setItem('motion_cart_id', cart.id)
      }
      // Parity code (3/5 packs) + first-box code (subscriptions). Shopify resolves them
      // per charge: the first-box code wins the first charge, MIXBOX handles renewals.
      const codes: string[] = []
      // Subscriptions: keep only the volume parity code (MIXBOX) — no first-box discount.
      // One-time: 40% off the first order comes from code STEVE (new customers) at checkout.
      if (pack > 1 && BOX_CODE[pack]) codes.push(BOX_CODE[pack].code)
      if (codes.length) {
        try { cart = await applyDiscountCodes(cart.id, codes) } catch { /* keep cart if codes fail */ }
      }
      void tagCartWithAffiliate(cart.id).catch(() => {})
      localStorage.setItem('motion_cart_count', String(cart.totalQuantity))
      window.dispatchEvent(new Event('motion:cart-updated'))
      klAddedCartItems(cart, lines)
      fbAddToCart({
        name: `MOTION Performance Pouches: ${flavor} (${pack} can${pack > 1 ? 's' : ''})`,
        id: canId,
        price: displayPerCanD,
        quantity: pack,
        value: totalD,
      })
      snapAddCart({ price: totalD, itemIds: [canId], category: 'pouches', numberItems: pack })
      showToast('Added to cart')
      window.dispatchEvent(new Event('motion:cart-open'))
    } catch {
      showToast('Something went wrong. Please try again.')
    } finally {
      setLoading(false)
    }
  }, [flavor, pack, variants, sellingPlan, isSub, totalD, displayPerCanD])

  return (
    <>
      <div className="field-label">1 &middot; Choose your flavor</div>
      <div className="chips" id="flavorChips">
        {FLAVORS.map(f => (
          <button
            key={f.label}
            className="chip"
            aria-pressed={flavor === f.label}
            onClick={() => {
              setFlavor(f.label)
              window.dispatchEvent(new CustomEvent('motion:flavor-changed', { detail: f.label }))
            }}
          >
            <span className="sw" style={{ background: f.color }} />
            {f.short}
          </button>
        ))}
      </div>

      <div className="field-label">2 &middot; Choose your plan</div>
      <div className="plans" id="plans">
        <div className="plan" aria-pressed={isSub} onClick={() => selectPlan('sub')}>
          <span className="save-badge">Save {Math.round(planPct)}%{pack === 5 ? ' + free shipping' : ''}</span>
          <span className="pl">
            <span className="radio" />
            <span>
              <span className="name">Subscribe &amp; Save</span>
              <span className="desc">Delivered monthly &middot; cancel anytime</span>
            </span>
          </span>
          <span className="price">
            <span className="now">{fmt(subPerCanD)}/can</span>
            <span className="was">{fmt(oncePerCan)}/can</span>
            <span className="sub-tot">{fmt(subTotalD)}/mo</span>
          </span>
        </div>
        <div className="plan" aria-pressed={!isSub} onClick={() => selectPlan('once')}>
          <span className="pl">
            <span className="radio" />
            <span>
              <span className="name">One-time purchase</span>
              <span className="desc">No commitment</span>
            </span>
          </span>
          <span className="price">
            <span className="now">{fmt(oncePerCan)}/can</span>
            <span className="sub-tot">{fmt(onceTotal)} total</span>
          </span>
        </div>
      </div>

      <div className="field-label">3 &middot; How many cans</div>
      <div className="chips chips-qty" id="qtyChips">
        {availablePacks.map(p => {
          const mr = BOX_CODE[p]?.rate ?? 0
          const ea = afterRate(isSub ? canSubCents : canOnceCents, mr)
          const badge = p === 3 ? 'Popular' : p === 5 ? 'Best value' : null
          return (
            <button
              key={p}
              className="chip"
              aria-pressed={pack === p}
              onClick={() => setPack(p)}
            >
              {badge && <span className="qty-badge">{badge}</span>}
              <span className="chip-l1">{p} can{p > 1 ? 's' : ''}</span>
              <span className="chip-l2">{fmt(ea)}/ea</span>
            </button>
          )
        })}
      </div>

      <div className="buy-total">
        <div>
          <div className="t" id="totalPrice">{fmt(totalD)}</div>
          <div className="per">
            <span id="perCan">{fmt(displayPerCanD)} / can</span>
            {isSub && <> &nbsp;&middot;&nbsp; <s id="wasTotal">{fmt(onceTotal)}</s></>}
          </div>
        </div>
        {isSub && (
          <div className="per" id="saveLine" style={{ textAlign: 'right', color: 'var(--cyan)', fontWeight: 700 }}>
            Save {Math.round(planPct)}%
          </div>
        )}
      </div>

      {isSub && (
        <div className="renew" id="renewNote">
          {fmt(subTotalD)} / mo ({fmt(subPerCanD)}/can) &middot; delivered monthly &middot; skip or cancel anytime
        </div>
      )}

      <button
        className="btn btn-primary btn-lg"
        id="addBtn"
        onClick={handleAddToCart}
        disabled={loading}
        style={{ width: '100%' }}
      >
        {loading ? 'Adding…' : `Add to cart: ${fmt(totalD)}`}
      </button>

      {variant === 'home' ? (
        <div className="buy-note">
          <span><i className="dot" /> <a href={RETURN_POLICY_URL}>{RETURN_POLICY_SHORT}</a></span>
          <span><i className="dot" /> Free shipping over $50</span>
          <span><i className="dot" /> Ships in 1&ndash;2 days</span>
        </div>
      ) : (
        <>
          <div className="pay">
            <b>Secure checkout</b> &middot; Visa &middot; Mastercard &middot; Amex &middot; Apple&nbsp;Pay &middot; Shop&nbsp;Pay
          </div>
          <div className="reassure">
            <span><i className="dot" /> <a href={RETURN_POLICY_URL}>{RETURN_POLICY_SHORT}</a></span>
            <span><i className="dot" /> Ships in 1&ndash;2 business days</span>
          </div>
        </>
      )}

      <div className="sticky-buy" id="stickyBuy">
        <div className="p">
          <small>MOTION Performance Pouches</small>
          <span id="stickyPrice">{fmt(totalD)}</span>
        </div>
        <button className="btn btn-primary" onClick={handleAddToCart} disabled={loading}>
          {loading ? 'Adding…' : 'Add to cart'}
        </button>
      </div>
    </>
  )
}
