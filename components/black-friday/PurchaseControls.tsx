"use client";

import type { CSSProperties } from 'react';
import type { PurchaseControlsProps } from '@/components/ShopPurchaseControls';
import { LIST_PRICE_PER_CAN, onceePerCan, subPricingForPack } from '@/lib/buybox-v2';
import { onceSalePerCan, subscriptionSalePerCan, blackFridayActive } from '@/lib/black-friday-offer';
import { SHOP_FLAVORS } from '@/lib/shop-flavors';
import { SlashedPrice } from './Brand';
import styles from './BoxBuilder.module.css';

const money = (value: number) => `$${value.toFixed(2)}`;
export default function PurchaseControls(p: PurchaseControlsProps & { existing: boolean; onViewFlavor: (flavor: string) => void }) {
  const sale = blackFridayActive(p.campaignNow || undefined);
  const unavailableSelected = p.unavailable.some(flavor => p.box[flavor] > 0) || (p.boxCount === 0 && p.unavailable.includes(p.flavor));
  const valid = p.boxReady && p.boxCount >= p.pack && p.connected && !unavailableSelected;
  const compareWithSingles = !p.isSub && !sale;
  const comparisonLabel = compareWithSingles ? 'Single-can total' : 'One-time price';
  const comparisonPerCan = (count: number) => compareWithSingles ? LIST_PRICE_PER_CAN : onceePerCan(count);
  const comparison = Math.round(comparisonPerCan(p.count) * p.count * 100) / 100;
  const label = !p.connected ? 'Checkout unavailable' : p.loading ? 'Adding to bag…' : unavailableSelected ? 'Sold out · Restocking' : p.boxCount < p.pack ? `Choose ${Math.max(p.pack - p.boxCount, 0)} more cans` : `Add to bag · ${money(p.total)}`;
  return <div className={`bf-builder-controls ${styles.controls}`}>
    <div className="bf-builder-price" aria-live="polite"><strong>{money(p.total)}</strong>{p.total < comparison && <SlashedPrice amount={money(comparison)} label={comparisonLabel} />}<span>{p.isSub ? sale ? 'FIRST SUBSCRIPTION BOX · 50% OFF' : 'FIRST SUBSCRIPTION BOX' : sale ? 'ONE-TIME BOX · 35% OFF' : 'ONE-TIME BOX'}</span></div>
    <p className="bf-price-detail">{p.count} {p.count === 1 ? 'can' : 'cans'} · {money(p.perCan)}/can{p.isSub && <> · Then <b>{money(p.renewal)}/month</b></>}</p>
    <p className={styles.selectionSummary} aria-live="polite">{p.boxCount ? Object.entries(p.box).filter(([, quantity]) => quantity > 0).map(([flavor, quantity]) => `${quantity} ${flavor}`).join(' + ') : `${p.flavor}: 0 cans selected`} · {p.isSub ? 'Subscription' : 'One-time'} · {money(p.total)}</p>
    <button type="button" className="bf-button bf-primary bf-add-box" disabled={!valid || p.loading} aria-busy={p.loading} onClick={p.add}>{label}</button>
    <p className="bf-renewal bf-purchase-renewal">{p.isSub ? <>Then <b>{money(p.renewal)} every month</b> until canceled. Skip or cancel anytime.</> : 'One payment. No recurring charges.'} Taxes and shipping calculated at checkout.</p>
    <fieldset className="bf-builder-field" aria-label="Delivery options" disabled={p.loading}>
      <div className="bf-delivery-options">
        <button type="button" aria-pressed={p.isSub} onClick={() => p.selectPlan('sub')}><span className="bf-radio-dot" /><span>Subscribe &amp; save</span><span className="bf-delivery-savings">{sale ? "50% OFF FIRST BOX" : "MONTHLY DELIVERY"}</span></button>
        <button type="button" aria-pressed={!p.isSub} onClick={() => p.selectPlan('once')}><span className="bf-radio-dot" /><span>One-time purchase</span><span className="bf-delivery-savings">{sale ? "35% OFF" : "ONE PAYMENT"}</span></button>
      </div>
      <p>{p.isSub ? `${money(p.total)} for your first box. Then ${money(p.renewal)} every month until canceled. Skip or cancel anytime.` : p.existing ? 'Your existing subscription stays unchanged.' : 'One payment. No recurring charges.'}</p>
    </fieldset>
    <fieldset className="bf-builder-field" aria-label="Box size" disabled={p.loading}>
      <div className={`bf-pack-options ${styles.packOptions}`}>{(p.isSub ? [3, 5, 10, 20] : [1, 3, 5, 10, 20]).map(n => {
        const total = Math.round(n * (p.isSub ? subscriptionSalePerCan(n, subPricingForPack(n).firstPerCan, p.campaignNow || undefined) : onceSalePerCan(n, onceePerCan(n), p.campaignNow || undefined)) * 100) / 100;
        const compareTotal = Math.round(comparisonPerCan(n) * n * 100) / 100;
        return <button type="button" className={p.pack === n ? 'bf-selected' : ''} aria-label={`${n} ${n === 1 ? 'can' : 'cans'}`} aria-pressed={p.pack === n} onClick={() => p.choosePack(n)} key={n}>
          <strong>{n}<small>{n === 1 ? 'CAN' : 'CANS'}</small></strong>
          {total < compareTotal && <SlashedPrice amount={money(compareTotal)} label={comparisonLabel} />}
          <span>{money(total)}</span>
        </button>;
      })}</div>
      {compareWithSingles && <p>Crossed-out totals compare with buying individual cans at {money(LIST_PRICE_PER_CAN)} each. Bulk savings are already included.</p>}
    </fieldset>
    <fieldset id="choose-flavors" tabIndex={-1} className={`bf-builder-field ${styles.mix}`} disabled={p.loading}>
      <legend>Customize mix</legend>
      <div className={styles.cards} role="group" aria-label="Flavor quantities">
        {SHOP_FLAVORS.map(f => <div className={styles.card} key={f.theme} data-selected={p.box[f.label] > 0 || undefined} style={{ '--flavor': f.color } as CSSProperties}>
          <div className={styles.flavorIdentity}><button type="button" className={styles.flavorName} disabled={p.unavailable.includes(f.label)} onClick={() => { p.selectFlavor(f.label); p.onViewFlavor(f.label); }} aria-label={`Fill box with ${f.label}`} aria-pressed={!p.mixed && p.box[f.label] > 0}><span className={styles.dot} aria-hidden="true" />{f.theme === 'blue' ? 'Blue Raz' : f.label}</button><small className={styles.flavorStatus}>{p.unavailable.includes(f.label) ? 'Sold out / Restocking' : 'In stock'}</small></div>
          <div className={styles.stepper}>
            <button type="button" aria-label={`Remove ${f.label}`} disabled={p.box[f.label] === 0} onClick={() => p.step(f.label, -1)}>−</button>
            <output aria-label={`${f.label} quantity`}>{p.box[f.label]}</output>
            <button type="button" aria-label={`Add ${f.label}`} disabled={p.unavailable.includes(f.label) || p.boxCount >= p.maxCans} onClick={() => p.step(f.label, 1)}>+</button>
          </div>
        </div>)}
      </div>
      <div className={styles.mixActions}><p role="status">{p.boxCount < p.pack ? `Choose ${p.pack - p.boxCount} more ${p.pack - p.boxCount === 1 ? 'can' : 'cans'} to complete your box.` : `${p.boxCount} cans selected.${p.pack >= 5 ? ' Add more for a larger box.' : ''}`}</p><button type="button" disabled={p.unavailable.length >= SHOP_FLAVORS.length} onClick={p.selectVariety}>Variety mix</button></div>
    </fieldset>
    {p.isSub && <p className="bf-small-print">First-box savings apply automatically. Crossed-out amounts are regular one-time pouch prices.</p>}
    {p.error && <p role="alert">{p.error}</p>}
    {unavailableSelected && <p role="alert">{p.flavor} is sold out and restocking. Nothing has been substituted. Choose an available flavor to continue.</p>}
  </div>;
}
