'use client'
import { useState } from 'react'
import Image from 'next/image'
import Icon from './icons'
import { createCart, applyDiscountCodes, updateCartAttributes } from '@/lib/shopify'
import { standardCheckoutUrl } from '@/lib/checkout-url'

export interface ShopFlavor {
  name: string
  variantId: string
  image: string
  available: boolean
}

interface Props {
  flavors: ShopFlavor[]
  retail: number // retail price of one can
  partnerPrice: number
  cap: number // cans per month at the partner price (0 = no cap)
  used: number // cans already bought this month
  partnerCode: string
}

const money = (n: number) => `$${n.toFixed(2)}`

// Partner shop: the partner's own product at the partner price. Builds a one-time cart of 1-can
// variants, applies the partner's private price code, and goes straight to Shopify checkout.
export default function PartnerShop({ flavors, retail, partnerPrice, cap, used, partnerCode }: Props) {
  const [qty, setQty] = useState<Record<string, number>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const left = cap > 0 ? Math.max(0, cap - used) : Infinity
  const cans = Object.values(qty).reduce((a, b) => a + b, 0)
  const total = cans * partnerPrice
  const bump = (id: string, d: number) => {
    setError('')
    setQty((q) => {
      const next = Math.max(0, (q[id] ?? 0) + d)
      if (d > 0 && cans >= left) return q
      return { ...q, [id]: next }
    })
  }

  const checkout = async () => {
    if (!cans) return
    setBusy(true); setError('')
    try {
      const res = await fetch('/api/affiliate/stash', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cans }),
      })
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; code?: string; error?: string }
      if (!res.ok || !data.ok || !data.code) {
        setError(data.error || 'Something went wrong. Please try again.')
        return
      }
      const lines = flavors.filter((f) => (qty[f.variantId] ?? 0) > 0).map((f) => ({ merchandiseId: f.variantId, quantity: qty[f.variantId] }))
      let cart = await createCart(lines)
      cart = await applyDiscountCodes(cart.id, [data.code])
      if (!cart.discountCodes.some((d) => d.applicable)) {
        setError('Your partner price could not be applied. Please contact us before ordering.')
        return
      }
      await updateCartAttributes(cart.id, [{ key: 'motion_partner_order', value: partnerCode }])
      window.location.href = standardCheckoutUrl(cart.checkoutUrl)
    } catch {
      setError('Something went wrong. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="pp-shop">
      <div className="pp-shop-list">
        {flavors.map((f) => {
          const n = qty[f.variantId] ?? 0
          return (
            <div key={f.variantId} className={`pp-flavor${f.available ? '' : ' out'}`}>
              <Image src={f.image} alt={`MOTION ${f.name} can`} width={168} height={168} />
              <div className="pp-flavor-info">
                <b>{f.name}</b>
                {f.available
                  ? <div><span className="pp-price">{money(partnerPrice)}</span><s>{money(retail)}</s></div>
                  : <div className="pp-muted">Sold out</div>}
              </div>
              {f.available && (
                <div className="pp-stepper">
                  <button type="button" onClick={() => bump(f.variantId, -1)} disabled={n === 0} aria-label={`Remove one ${f.name}`}><Icon name="minus" size={16} stroke={2.6} /></button>
                  <span aria-live="polite">{n}</span>
                  <button type="button" className="add" onClick={() => bump(f.variantId, 1)} disabled={cans >= left} aria-label={`Add one ${f.name}`}><Icon name="plus" size={16} stroke={2.6} /></button>
                </div>
              )}
            </div>
          )
        })}
      </div>

      <div className="pp-shop-side">
        <div className="pp-card">
          <div className="pp-sumrow"><span>{cans} {cans === 1 ? 'can' : 'cans'} at {money(partnerPrice)}</span><span>{money(total)}</span></div>
          <div className="pp-sumrow"><span>You save vs. retail</span><span className="pp-cyan">{money(Math.max(0, cans * (retail - partnerPrice)))}</span></div>
          <div className="pp-sumtotal"><span>Total before shipping</span><b>{money(total)}</b></div>
          <button type="button" className="btn btn-primary btn-lg pp-wide" onClick={checkout} disabled={!cans || busy}>
            {busy ? 'Opening checkout…' : 'Checkout'}
          </button>
          {error && <p className="partner-err" role="alert">{error}</p>}
          {cap > 0 && <p className="pp-fine">{left === 0 ? `You have used all ${cap} partner-price cans this month.` : `${left} of ${cap} partner-price cans left this month.`}</p>}
          <p className="pp-fine">Your own orders don&rsquo;t earn commission or count toward your tier.</p>
        </div>
      </div>
    </div>
  )
}
