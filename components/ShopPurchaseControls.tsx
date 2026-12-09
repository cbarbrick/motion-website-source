"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { onceePerCan, subPricingForPack } from "@/lib/buybox-v2";
import { onceSalePerCan, subscriptionSalePerCan } from "@/lib/black-friday-offer";
import { SHOP_FLAVORS } from "@/lib/shop-flavors";
import { subscriptionEntries, ENTRY_MULTIPLIER, SUBSCRIPTION_ENTRIES_PER_DOLLAR } from "@/lib/campaign";
import ShopOrderSummary from "./ShopOrderSummary";
import ShopEntryEstimate from "./ShopEntryEstimate";
import FirstBoxOffer, { type ReferralOffer } from "./FirstBoxOffer";
import styles from "./Shop.module.css";
import { SlashedPrice } from "./black-friday/Brand";

export interface PurchaseControlsProps {
  bundleVariant?: "control" | "larger";
  referralOffer?: ReferralOffer;
  entryExplanationInDetails?: boolean;
  flavor: string;
  mixed: boolean;
  pack: number;
  isSub: boolean;
  box: Record<string, number>;
  boxCount: number;
  maxCans: number;
  count: number;
  boxReady: boolean;
  total: number;
  perCan: number;
  renewal: number;
  renewalPerCan: number;
  loading: boolean;
  connected: boolean;
  selectionReady?: boolean;
  unavailable: string[];
  live: boolean;
  campaignNow: number;
  error?: string;
  selectFlavor: (flavor: string) => void;
  selectVariety: () => void;
  selectPlan: (plan: "sub" | "once") => void;
  choosePack: (pack: number) => void;
  step: (flavor: string, delta: number) => void;
  add: () => void;
}
const money = (n: number) => `$${n.toFixed(2)}`;

export default function ShopPurchaseControls(p: PurchaseControlsProps) {
  const host = useRef<HTMLDivElement>(null);
  const checkoutButton = useRef<HTMLButtonElement>(null);
  const [showMobileCheckout, setShowMobileCheckout] = useState(false);
  const packs = p.isSub ? (p.bundleVariant === "control" ? [3, 5] : p.bundleVariant === "larger" ? [5, 10, 20] : [3, 5, 10, 20]) : [1, 3, 5, 10, 20];
  const missing = Math.max(p.pack - p.boxCount, 0);
  const unavailableSelected = p.unavailable.some(flavor => p.box[flavor] > 0);
  const ready = p.boxReady && !unavailableSelected && p.connected;
  const oneTimeTotal = Math.round(onceePerCan(p.count) * p.count * 100) / 100;
  const saving = Math.max(0, oneTimeTotal - p.total);
  const checkoutLabel = !p.connected ? "Checkout unavailable" : p.loading ? "Adding to cart…"
    : unavailableSelected ? "Update your flavors" : !p.boxReady ? `Choose ${missing} more ${missing === 1 ? "can" : "cans"}` : `Add to cart · ${money(p.total)}`;

  useEffect(() => {
    const container = host.current;
    const button = checkoutButton.current;
    if (!container || !button) return;
    let onScreen = false;
    let buttonVisible = false;
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.target === container) onScreen = entry.isIntersecting;
        if (entry.target === button) buttonVisible = entry.isIntersecting;
      }
      setShowMobileCheckout(onScreen && !buttonVisible);
    }, { rootMargin: "-76px 0px -100px 0px" });
    observer.observe(container);
    observer.observe(button);
    return () => observer.disconnect();
  }, []);

  return (
    <div className={styles.controls} ref={host} data-subscription-savings={p.isSub && saving > 0 || undefined}>
      <div className={styles.configuration}>
        {p.referralOffer && <FirstBoxOffer total={p.total} regularTotal={oneTimeTotal} referral={p.referralOffer} isSubscription={p.isSub} />}
        <div className={styles.pricePreview} aria-live="polite" aria-atomic="true">
          <div><strong>{money(p.total)}</strong><span>/{p.isSub ? "first box" : "box"}</span>
            {p.isSub && saving > 0 && <SlashedPrice className={styles.originalPrice} amount={money(oneTimeTotal)} />}
          </div>
          <p>{p.count} {p.count === 1 ? "can" : "cans"} · <span className={styles.firstUnitPrice}>{money(p.perCan)}</span> each{p.isSub && <> · then {money(p.renewal)}/month ({money(p.renewalPerCan)} per can)</>}</p>
        </div>

        {p.live && p.isSub && <ShopEntryEstimate total={p.total} now={p.campaignNow} explanationInDetails={p.entryExplanationInDetails} />}

        <fieldset className={styles.field} disabled={p.loading} aria-label="Box size">
          <div className={styles.packs} data-entry-badges={p.live || undefined}>
            {packs.map(n => <button type="button" key={n} aria-label={`${n}${n === 20 ? " or more" : ""} ${n === 1 ? "can" : "cans"}`} aria-pressed={p.pack === n} onClick={() => p.choosePack(n)}>
              {p.live && <span className={styles.packEntries}>{p.isSub ? <><b>{subscriptionEntries(subscriptionSalePerCan(n, subPricingForPack(n).firstPerCan, p.campaignNow || undefined) * n, new Date(p.campaignNow)).toLocaleString("en-US")}</b><span>est. entries</span></> : "For subscribers"}</span>}
              <span className={styles.packCount}>{n}{n === 20 ? "+" : ""}<small>{n === 1 ? "can" : "cans"}</small></span>
              {p.isSub && <SlashedPrice className={styles.packOriginalPrice} amount={money(onceePerCan(n) * n)} />}
              <span className={styles.packPrice}>{n === 20 ? "From " : ""}{money((p.isSub ? subscriptionSalePerCan(n, subPricingForPack(n).firstPerCan, p.campaignNow || undefined) : onceSalePerCan(n, onceePerCan(n), p.campaignNow || undefined)) * n)}</span>
              <span className={styles.packUnit}>{money(p.isSub ? subscriptionSalePerCan(n, subPricingForPack(n).firstPerCan, p.campaignNow || undefined) : onceSalePerCan(n, onceePerCan(n), p.campaignNow || undefined))}/can</span>
            </button>)}
          </div>
          {p.live && p.isSub && <p className={styles.fieldHint}>{ENTRY_MULTIPLIER}X entries: {SUBSCRIPTION_ENTRIES_PER_DOLLAR} per whole eligible $1, after discounts and before tax and shipping.</p>}
          {p.pack >= 5 && <p className={styles.fieldHint}>Want more? Increase any flavor below. The same per-can rate applies above 20 cans, subject to availability.</p>}
        </fieldset>

        <fieldset id="choose-flavors" className={`${styles.field} ${styles.flavorTarget}`} tabIndex={-1} disabled={p.loading}>
          <legend>{p.pack > 1 ? "Customize mix" : "Pick your flavor"}</legend>
          <div className={styles.lineup} role="group" aria-label="Flavor quantities">
            {SHOP_FLAVORS.map(f => <div className={styles.lineupCard} key={f.label}
              data-selected={p.box[f.label] > 0 || undefined}
              style={{ "--flavor": f.color } as CSSProperties}>
              <div className={styles.flavorIdentity}><button type="button" className={styles.lineupName}
                aria-label={p.pack > 1 ? `Fill box with ${f.label}` : f.label}
                aria-pressed={!p.mixed && p.box[f.label] > 0}
                disabled={p.unavailable.includes(f.label)} onClick={() => p.selectFlavor(f.label)}>
                <span className={styles.flavorDot} aria-hidden="true" />{f.theme === "blue" ? "Blue Raz" : f.label}
              </button><small className={styles.flavorStatus}>{p.unavailable.includes(f.label) ? "Sold out" : "In stock"}</small></div>
              {p.pack > 1 ? <div className={styles.stepper}>
                <button type="button" onClick={() => p.step(f.label, -1)} disabled={p.box[f.label] <= 0} aria-label={`Remove ${f.label}`}>−</button>
                <input type="number" min={0} step={1} aria-label={`${f.label} cans`} value={p.box[f.label]} disabled={p.unavailable.includes(f.label)}
                  onChange={event => { const next = Number(event.target.value); if (Number.isSafeInteger(next) && next >= 0) p.step(f.label, next - p.box[f.label]); }} />
                <button type="button" onClick={() => p.step(f.label, 1)} disabled={p.boxCount >= p.maxCans || p.unavailable.includes(f.label)} aria-label={`Add ${f.label}`}>+</button>
              </div> : <span className={styles.singleFlavorState}>{p.unavailable.includes(f.label) ? "Sold out" : p.box[f.label] > 0 ? "Selected" : "Select flavor"}</span>}
            </div>)}
          </div>
          {p.pack > 1 && <div className={styles.mixActions}>
            <p className={styles.fieldHint} role="status">{missing > 0 ? `Choose ${missing} more ${missing === 1 ? "can" : "cans"} to complete your box.` : ""}</p>
            <button type="button" onClick={p.selectVariety} disabled={p.unavailable.length >= SHOP_FLAVORS.length}>Variety mix</button>
          </div>}
        </fieldset>

        <fieldset className={styles.field} disabled={p.loading}>
          <legend>Your delivery</legend>
          <div className={styles.plans}>
            <button type="button" aria-pressed={p.isSub} onClick={() => p.selectPlan("sub")}><span className={styles.radio} />Subscribe &amp; save</button>
            <button type="button" aria-pressed={!p.isSub} onClick={() => p.selectPlan("once")}><span className={styles.radio} />One-time</button>
          </div>
          <p className={styles.fieldHint}>{p.isSub ? `Then ${money(p.renewal)} every month. Skip or cancel anytime.` : "One payment. No subscription."}</p>
        </fieldset>

        {!p.isSub && p.live && <p className={styles.fieldHint}>Already subscribed? One-time pouches contribute to your estimated entries when you use your subscription email. <a href="/win">Review all entry requirements</a>.</p>}

        <ShopOrderSummary isSub={p.isSub} count={p.count} total={p.total} renewal={p.renewal} />

        <div className={styles.checkout}>
          {p.isSub && !p.referralOffer && <FirstBoxOffer total={p.total} regularTotal={oneTimeTotal} />}
          <button ref={checkoutButton} type="button" className={styles.addButton} disabled={p.loading || !ready} onClick={p.add} aria-busy={p.loading}>{checkoutLabel}</button>
          <p className={styles.renewal}>{p.isSub ? <>Then <b>{money(p.renewal)} every month</b> until canceled. Skip or cancel anytime.</> : "No recurring charges."} Taxes and shipping at checkout.</p>
          <div className={styles.checkoutHelp} aria-label="Order help">
            <a href="https://shop.motionpouches.com/policies/shipping-policy">Shipping</a>
            <a href="https://shop.motionpouches.com/policies/refund-policy">Returns</a>
            <a href="/account">Manage subscription</a>
          </div>
          {p.error && <p className={styles.checkoutError} role="alert">{p.error}</p>}
          {unavailableSelected && <p className={styles.checkoutError} role="status">Replace the unavailable flavor to continue.</p>}
        </div>
      </div>

      <div className={styles.mobileCheckout} data-visible={showMobileCheckout || undefined}>
        <div><strong>{money(p.total)}</strong>{p.isSub && saving > 0 && <SlashedPrice className={styles.mobileOriginalPrice} amount={money(oneTimeTotal)} />}</div>
        <button type="button" disabled={p.loading || !ready} onClick={p.add} aria-busy={p.loading}>{checkoutLabel}</button>
        <p>{p.isSub ? `Then ${money(p.renewal)}/month until canceled. Cancel anytime.` : "One payment. No subscription."}</p>
      </div>
    </div>
  );
}
