// Referral attribution is independent of discounts and optional marketing analytics.
export const REF_COOKIE = 'motion_ref'
export const REF_ATTR = 'motion_ref'
export const REF_SOURCE_ATTR = 'motion_ref_source'
export const BRENDAN_PATH = '/brendan-allen'

export function isBrendanPage(path = typeof location === 'undefined' ? '' : location.pathname): boolean {
  return path.replace(/\/$/, '') === BRENDAN_PATH
}

export function normalizeReferral(value: string): string | null {
  const code = value.trim().toUpperCase()
  return /^[A-Z0-9][A-Z0-9_-]{1,39}$/.test(code) ? code : null
}

export function getRefCode(): string | null {
  if (typeof document === 'undefined') return null
  if (isBrendanPage()) return 'ALLIN'
  try {
    const value = document.cookie.match(/(?:^|;\s*)motion_ref=([^;]+)/)?.[1]
    const code = value ? normalizeReferral(decodeURIComponent(value)) : null
    // Brendan is page-only. A previous visit or manually entered code cannot credit the main shop.
    return code === 'ALLIN' ? null : code
  } catch { return null }
}

export function isBrendanCart(attributes: { key: string; value: string }[] = []): boolean {
  return attributes.some(a => a.key === REF_ATTR && a.value === 'ALLIN') &&
    attributes.some(a => a.key === REF_SOURCE_ATTR && a.value === BRENDAN_PATH)
}

export function getReferralProof(): string | null {
  if (typeof document === 'undefined') return null
  try { return decodeURIComponent(document.cookie.match(/(?:^|;\s*)motion_ref_proof=([^;]+)/)?.[1] || '') || null } catch { return null }
}

export function referralAttributes(code: string, existing: { key: string; value: string }[] = []) {
  return [
    ...existing.filter(a => ![REF_ATTR, 'motion_ref_at', REF_SOURCE_ATTR, 'motion_ref_proof', 'motion_ref_channel'].includes(a.key)),
    { key: REF_ATTR, value: code },
    ...(typeof document !== 'undefined' && document.cookie.match(/(?:^|;\s*)motion_ref_channel=google_ads(?:;|$)/) ? [{ key: 'motion_ref_channel', value: 'google_ads' }] : []),
    ...(getReferralProof()?.startsWith(code + '.') ? [{ key: 'motion_ref_proof', value: getReferralProof()! }] : []),
    { key: 'motion_ref_at', value: new Date().toISOString() },
    { key: REF_SOURCE_ATTR, value: code === 'ALLIN' ? BRENDAN_PATH : 'storefront' },
  ]
}
