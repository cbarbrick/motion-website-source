'use client'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { ProductVariant, SellingPlan } from '@/lib/types'
import { startCheckout } from '@/lib/start-checkout'
import BuildABox from '@/components/BuildABox'
import FirstBoxOffer, { type ReferralOffer } from '@/components/FirstBoxOffer'
import { onceePerCan } from '@/lib/buybox-v2'
import type { PurchaseControlsProps } from '@/components/ShopPurchaseControls'
import { SHOP_FLAVORS } from '@/lib/shop-flavors'
import styles from './BrendanQuickBuy.module.css'

type QuickBuyProps = { variants?: ProductVariant[]; sellingPlan: SellingPlan | null; initialNow: number; athleteName: string; referralOffer?: ReferralOffer }

export default function AthleteQuickBuy({ variants, sellingPlan, initialNow, athleteName, referralOffer }: QuickBuyProps) {
  const [open, setOpen] = useState(false)
  return <><button className={styles.buy} type="button" onClick={() => setOpen(true)}>BUY NOW</button>{open && createPortal(<QuickBuyPanel athleteName={athleteName} referralOffer={referralOffer} variants={variants} sellingPlan={sellingPlan} initialNow={initialNow} close={() => setOpen(false)} />, document.body)}</>
}
function QuickBuyPanel({ variants, sellingPlan, initialNow, athleteName, referralOffer, close }: QuickBuyProps & { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = dialog.current
    const focus = document.activeElement as HTMLElement | null
    const overflow = document.body.style.overflow
    el?.showModal()
    document.body.style.overflow = 'hidden'
    return () => { el?.close(); document.body.style.overflow = overflow; if (focus?.isConnected) focus.focus({ preventScroll: true }) }
  }, [])
  return <dialog ref={dialog} className={styles.dialog} aria-labelledby="quick-buy-heading" onCancel={event => { event.preventDefault(); close() }} onClick={event => { if (event.target === event.currentTarget) close() }}><div className={styles.inner}><header><div><p>{athleteName.toUpperCase()} × MOTION</p><h2 id="quick-buy-heading">Make it your box.</h2></div><button type="button" aria-label="Close quick buy" onClick={close} autoFocus>×</button></header><div className={styles.builder}><BuildABox variants={variants} sellingPlan={sellingPlan} initialNow={initialNow} initialFlavor="Mint" presentation="shop" referralOffer={referralOffer} entryExplanationInDetails onCartReady={cart => { close(); window.requestAnimationFrame(() => startCheckout(cart)) }} renderControls={p => <QuickBuyControls {...p} />} /></div></div></dialog>
}

const money = (value: number) => `$${value.toFixed(2)}`
function QuickBuyControls(p: PurchaseControlsProps) {
  const unavailableSelected = p.unavailable.some(flavor => p.box[flavor] > 0)
  const ready = p.boxReady && p.connected && !unavailableSelected
  const label = !p.connected ? 'Checkout unavailable' : p.loading ? 'Preparing cart…' : unavailableSelected ? 'Update your flavors' : !p.boxReady ? `Choose ${Math.max(0, p.pack - p.boxCount)} more ${p.pack - p.boxCount === 1 ? "can" : "cans"}` : `Review cart & offers · ${money(p.total)}`
  return <div className={styles.controls}>
    {p.referralOffer && <FirstBoxOffer total={p.total} regularTotal={Math.round(onceePerCan(p.count) * p.count * 100) / 100} referral={p.referralOffer} isSubscription={p.isSub} />}
    <div className={styles.price} aria-live="polite"><strong>{money(p.total)}</strong><span>/{p.isSub ? 'first subscription box' : 'one-time box'}</span></div>
    <p className={styles.priceDetail}>{p.count} {p.count === 1 ? "can" : "cans"} · {money(p.perCan)} each{p.isSub && <> · then {money(p.renewal)}/month</>}</p>
    <fieldset disabled={p.loading}><legend>Your delivery</legend><div className={styles.planOptions}><button type="button" aria-pressed={p.isSub} onClick={() => p.selectPlan('sub')}>Subscribe &amp; save</button><button type="button" aria-pressed={!p.isSub} onClick={() => p.selectPlan('once')}>One-time purchase</button></div></fieldset>
    <fieldset disabled={p.loading}><legend>Box size</legend><div className={styles.packOptions}>{(p.isSub ? [3, 5, 10, 20] : [1, 3, 5, 10, 20]).map(n => <button type="button" key={n} aria-pressed={p.pack === n} onClick={() => p.choosePack(n)}>{n}<small>{n === 1 ? 'can' : 'cans'}</small></button>)}</div></fieldset>
    <fieldset disabled={p.loading}><legend>Your flavors</legend><div className={styles.flavors}>{SHOP_FLAVORS.map(f => <div key={f.label}><div><strong>{f.theme === 'blue' ? 'Blue Razz' : f.label}</strong><small>{p.unavailable.includes(f.label) ? 'Sold out' : 'In stock'}</small></div><div className={styles.stepper}><button type="button" aria-label={`Remove ${f.label}`} disabled={!p.box[f.label]} onClick={() => p.step(f.label, -1)}>−</button><output aria-label={`${f.label} quantity`}>{p.box[f.label]}</output><button type="button" aria-label={`Add ${f.label}`} disabled={p.unavailable.includes(f.label) || p.boxCount >= p.maxCans} onClick={() => p.step(f.label, 1)}>+</button></div></div>)}</div></fieldset>
    <button className={styles.continue} type="button" onClick={p.add} disabled={!ready || p.loading} aria-busy={p.loading}>{label}</button>
    <p className={styles.terms}>{p.isSub ? `First-box savings apply automatically. Then ${money(p.renewal)} every month until canceled. Skip or cancel anytime.` : 'One payment. No recurring charges.'} Taxes and shipping at checkout.</p>
    {p.referralOffer && !p.referralOffer.displayOnly && <p className={styles.referral}>Your order supports {p.referralOffer.athleteName} through {p.referralOffer.code}.</p>}
    {p.error && <p role="alert">{p.error}</p>}
    {!p.connected && <p role="alert">Availability is unavailable. <button type="button" onClick={() => window.location.reload()}>Refresh to try again</button>.</p>}
  </div>
}
