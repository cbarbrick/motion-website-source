import { parseShopSelection } from '../shop-selection';

// Eastern Standard Time is UTC-05:00 on both campaign dates.
export const CAMPAIGN_START = Date.parse('2026-11-27T00:00:00-05:00');
export const CAMPAIGN_END = Date.parse('2026-12-01T00:00:00-05:00');
export const ALERTS_START = Date.parse('2026-11-13T00:00:00-05:00');
export const DROPS = [
  { id: 'friday', name: 'Black Friday', date: 'NOV 27', start: Date.parse('2026-11-27T12:00:00-05:00'), end: Date.parse('2026-11-27T16:00:00-05:00') },
  { id: 'monday', name: 'Cyber Monday', date: 'NOV 30', start: Date.parse('2026-11-30T12:00:00-05:00'), end: Date.parse('2026-11-30T16:00:00-05:00') },
] as const;
export const PREVIEW_TIMES = {
  actual: { label: 'Today', at: null },
  alerts: { label: 'Nov 13 · Alerts', at: '2026-11-13T09:00:00-05:00' },
  friday: { label: 'Nov 27 · Drop open', at: '2026-11-27T12:00:00-05:00' },
  between: { label: 'Nov 28 · Between drops', at: '2026-11-28T10:00:00-05:00' },
  monday: { label: 'Nov 30 · Final hour', at: '2026-11-30T15:00:00-05:00' },
  closed: { label: 'Nov 30 · Drop closed', at: '2026-11-30T16:00:00-05:00' },
  ended: { label: 'Dec 1 · Campaign ended', at: '2026-12-01T09:00:00-05:00' },
} as const;
export type PreviewMode = keyof typeof PREVIEW_TIMES;
export function campaignState(now: number) {
  // Launch gate: no bonus claims until a server-enforced promotion is verified.
  const activeDrop: (typeof DROPS)[number] | null = null as (typeof DROPS)[number] | null;
  const nextDrop = DROPS.find(drop => now < drop.start) ?? null;
  return { activeDrop, nextDrop, ended: now >= CAMPAIGN_END, live: now >= CAMPAIGN_START && now < CAMPAIGN_END, alertsOpen: now >= ALERTS_START && now < DROPS[1].end };
}
export function remainingTime(deadline: number, now: number) {
  const seconds = Math.max(0, Math.ceil((deadline - now) / 1000));
  return [Math.floor(seconds / 3600), Math.floor(seconds % 3600 / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':');
}
export type BonusReason = 'window' | 'quantity' | 'claimed' | 'stock' | 'eligible';
// A pure eligibility model for local QA. Production MUST resolve identity, stock,
// redemption, discount stacking and timing on the commerce server, never the browser.
export function bonusEligibility({ now, paidCans, claimed, reservedStock }: { now: number; paidCans: number; claimed: boolean; reservedStock: number }): { eligible: boolean; reason: BonusReason } {
  if (!campaignState(now).activeDrop) return { eligible: false, reason: 'window' };
  if (!Number.isSafeInteger(paidCans) || paidCans < 5) return { eligible: false, reason: 'quantity' };
  if (claimed) return { eligible: false, reason: 'claimed' };
  if (!Number.isSafeInteger(reservedStock) || reservedStock < 1) return { eligible: false, reason: 'stock' };
  return { eligible: true, reason: 'eligible' };
}
export function previewProps(params: Record<string, string | string[] | undefined>) {
  const key: PreviewMode = 'actual';
  const at = PREVIEW_TIMES[key].at;
  return { initialNow: at ? Date.parse(at) : Date.now(), preview: key, existing: params.customer === 'existing', ...parseShopSelection(params) };
}
