/** Public Loox product data verified on November 18, 2026.
 * Verified product snapshot, not a live feed.
 * Source includes all ratings; selected quotes below do not determine the average.
 */
export const PRODUCT_REVIEW_PROOF = {
  rating: 4.3,
  count: 313,
  checkedAt: '2026-11-18',
  source: 'https://loox.io/widget/29H154cr3H/reviews/7582527914055',
  reviews: [
    { name: 'Luis M.', rating: 5, date: '2026-11-14', flavor: 'Mango', quote: 'Great Product!!  Feels like just enough flavor that brings in the MOTION. Very Worth The Try,,,', verified: true },
    { name: 'Mark A.', rating: 5, date: '2026-11-10', flavor: 'Blue Raspberry', quote: 'Use it every day!!', verified: true },
    { name: 'Ahmed S.', rating: 4, date: '2026-10-26', flavor: 'Blue Raspberry', quote: 'Loved the taste', verified: true },
  ],
} as const

export type VerifiedBatch = { shipsAt: string; expiresAt: string; verifiedAt: string; source: string }
// No confirmed fulfillment date was supplied. Do not substitute a countdown or inventory claim.
export const NEXT_BATCH: VerifiedBatch | null = null
export function nextBatchLabel(batch: VerifiedBatch | null, now: number): string | null {
  if (!batch?.source.trim()) return null
  const ships = Date.parse(batch.shipsAt), expires = Date.parse(batch.expiresAt), verified = Date.parse(batch.verifiedAt)
  if (![ships, expires, verified, now].every(Number.isFinite) || verified > now || expires <= now || ships <= now || expires > ships) return null
  return `Next batch ships ${new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' }).format(ships)}`
}
