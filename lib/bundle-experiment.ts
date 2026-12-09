import { hasConsent } from './privacy'

export const BUNDLE_EXPERIMENT = 'motion_bundle_sizes_v1'
export type BundleVariant = 'control' | 'larger'
const KEY = BUNDLE_EXPERIMENT

export function variantForBucket(bucket: number): BundleVariant {
  if (!Number.isInteger(bucket) || bucket < 0 || bucket > 0xffffffff) throw new Error('Invalid experiment bucket')
  return bucket < 0x80000000 ? 'control' : 'larger'
}

export function readBundleVariant(): BundleVariant | null {
  try {
    if (typeof window === 'undefined' || process.env.NEXT_PUBLIC_BUNDLE_EXPERIMENT !== 'true' || !hasConsent('analytics')) return null
    const saved = sessionStorage.getItem(KEY)
    return saved === 'control' || saved === 'larger' ? saved : null
  } catch { return null }
}

/** Called on mount, never during rendering. Consenting sessions stay in one group. */
export function assignBundleVariant(): BundleVariant | null {
  try {
    if (typeof window === 'undefined' || process.env.NEXT_PUBLIC_BUNDLE_EXPERIMENT !== 'true' || !hasConsent('analytics')) return null
    const saved = sessionStorage.getItem(KEY)
    if (saved === 'control' || saved === 'larger') return saved
    const variant = variantForBucket(crypto.getRandomValues(new Uint32Array(1))[0])
    sessionStorage.setItem(KEY, variant)
    return variant
  } catch { return null }
}

export function bundleExperimentAttributes() {
  const variant = readBundleVariant()
  return variant ? [{ key: '_motion_experiment', value: BUNDLE_EXPERIMENT }, { key: '_motion_variant', value: variant }] : []
}
