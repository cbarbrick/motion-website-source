/** One campaign clock for the storefront and the independent order ledger. Eastern time. */
export const GIVEAWAY_START = "2026-09-11T00:00:01-04:00";
export const GIVEAWAY_END =
  process.env.NEXT_PUBLIC_GIVEAWAY_END ?? "2026-11-12T23:59:59-05:00";
export const GIVEAWAY_LIVE =
  (process.env.NEXT_PUBLIC_GIVEAWAY_LIVE ?? "true") !== "false";
// Pouch subscriptions and subscriber capsule/merch purchases share a flat rate, with no bonus deadline.
export const ORIGINAL_ENTRIES_PER_DOLLAR = 5;
export const SUBSCRIPTION_ENTRIES_PER_DOLLAR = 50;
export const ENTRY_MULTIPLIER = SUBSCRIPTION_ENTRIES_PER_DOLLAR / ORIGINAL_ENTRIES_PER_DOLLAR;
export function giveawayOn(now = new Date()): boolean {
  const time = now.getTime();
  return (
    GIVEAWAY_LIVE &&
    time >= Date.parse(GIVEAWAY_START) &&
    time <= Date.parse(GIVEAWAY_END)
  );
}
export function entryRate(now = new Date()): number {
  return giveawayOn(now) ? SUBSCRIPTION_ENTRIES_PER_DOLLAR : 0;
}
/** Shared breakdown so the shop equation and awarded estimate always agree. */
export function subscriptionEntryBreakdown(dollars: number, now = new Date()) {
  const eligibleDollars = Number.isFinite(dollars) ? Math.max(0, Math.floor(dollars)) : 0;
  const entriesPerDollar = entryRate(now);
  const totalEntries = eligibleDollars * entriesPerDollar;
  return { eligibleDollars, entriesPerDollar, totalEntries };
}
export function subscriptionEntries(dollars: number, now = new Date()): number {
  return subscriptionEntryBreakdown(dollars, now).totalEntries;
}
