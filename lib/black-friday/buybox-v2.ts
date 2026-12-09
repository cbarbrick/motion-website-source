// ── MOTION Buy Page v2.2 — subscription config ──
// Resolved model (confirmed against the live store 9 Oct 2026): subscriptions run on the EXISTING
// product `motion-limitless-pouches` via its Recharge DYNAMIC-PRICING selling plan — 40% off the
// first box, then the member price. No new products, no new SKUs: the buy box builds a box from
// the per-can variants (one line per can, each with its real SKU, e.g. 10043-1), so orders pull
// through to SMC as individual can lines exactly as they do today.
//
// PRICING IS READ LIVE FROM THE PLAN, NOT HARDCODED. The site reads the plan's price adjustments
// from the Storefront API (first-box % + recurring %), so whatever David sets the recurring % to
// in Recharge, the displayed first-box and "then / month" prices follow automatically. Tuning the
// member price = one field in Recharge; the site never needs a code change for it.

// Two dynamic-pricing selling plans on motion-limitless-pouches (first box only, then member):
//   Plan A (2 & 3 can): 44% off first box -> $8.39/can, then 33.36% -> $9.99/can
//   Plan B (5 can):     48% off first box -> $7.79/can, then 40%    -> $8.99/can
// The buy box applies the matching plan id to each 1-can line based on box size, so the per-can
// price steps down on the 5-can (David's volume ladder) while orders still pull through as
// individual can lines with their real SKUs.
export const PLAN_A_ID = 'gid://shopify/SellingPlan/3231252551' // 2 & 3 can
export const PLAN_B_ID = 'gid://shopify/SellingPlan/3231350855' // 5 can

export interface SubPricing { planId: string; firstPerCan: number; memberPerCan: number }
// Box size -> which plan + the per-can first-box and member prices it produces (verify to the cent
// in a test checkout; per-can rounding can land 1-2c off the box figure).
export function subPricingForPack(pack: number): SubPricing {
  return pack >= 5
    ? { planId: PLAN_B_ID, firstPerCan: 7.79, memberPerCan: 8.99 }
    : { planId: PLAN_A_ID, firstPerCan: 8.39, memberPerCan: 9.99 }
}

export const LIST_PRICE_PER_CAN = 14.99 // the one-time single-can price (the strike-through source)

// One-time only: 1=$14.99, 2-4=$13.99, 5-9=$12.99, 10-19=$12.49, 20+=$11.99.
// Shopify's automatic 10/20-can tiers apply only to one-time single-can variants.
// Subscription prices and selling plans above are independent of this ladder.
export function onceePerCan(pack: number): number {
  if (pack <= 1) return 14.99
  if (pack >= 20) return 11.99
  if (pack >= 10) return 12.49
  return pack >= 5 ? 12.99 : 13.99
}

// One-time volume discount code applied per box size: $1/can off (2-3 cans) or $2/can off (5+).
// Fixed per-can amounts (appliesOnEachItem) so the charge lands exactly on David's numbers —
// a percentage can't hit $13.99 from the $14.99 can. 1-can one-time gets no code.
// At 10/20 cans Shopify selects the better automatic tier instead. Keeping the
// five-can code lets the cart fall back correctly if quantity drops below ten.
export function onceVolumeCode(pack: number): string | null {
  if (pack <= 1) return null
  return pack >= 5 ? 'ONCEVOL5' : 'ONCEVOL'
}

// The ladder strip (spec §5): four steps, per-can, last one accented. Reads the selected box size.
// 2/3-can: $14.99 -> $13.99 -> $9.99 -> $8.39 ; 5-can: $14.99 -> $12.99 -> $8.99 -> $7.79.
export function ladderSteps(pack: number): { label: string; value: number; accent?: boolean }[] {
  const sub = subPricingForPack(pack)
  const cans = pack >= 2 ? pack : 3 // show the 3-can step when a single can is selected
  return [
    { label: 'ONE CAN', value: 14.99 },
    { label: `${cans} CANS`, value: onceePerCan(cans) },
    { label: 'SUBSCRIBE', value: sub.memberPerCan },
    { label: 'FIRST BOX', value: sub.firstPerCan, accent: true },
  ]
}

// Shared campaign schedule and time-bound subscription entries.
export { GIVEAWAY_LIVE, GIVEAWAY_END, giveawayOn } from './campaign'
export { subscriptionEntries as entriesFor } from './campaign'

// Subscribe box presets (fixed per-can price across sizes — flat, which is how the plan already
// works). 1-can is one-time only; subscriptions start at 2 cans.
export const SUB_PACKS = [2, 3, 5]
export const DEFAULT_SUB_PACK = 3

// One-time tiers (same existing product, no plan). Prices read from the live variants; these are
// the expected values for reference/QA.
export const ONCE_PACKS = [1, 2, 3, 5]
export const DEFAULT_ONCE_PACK = 1
