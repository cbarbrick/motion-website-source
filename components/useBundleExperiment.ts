'use client'

import { useSyncExternalStore } from 'react'
import { assignBundleVariant, BUNDLE_EXPERIMENT, type BundleVariant } from '@/lib/bundle-experiment'
import { trackShopEvent } from '@/lib/cro-analytics'

const enabled = process.env.NEXT_PUBLIC_BUNDLE_EXPERIMENT === 'true'
type Snapshot = BundleVariant | 'pending' | 'off'
let value: Snapshot = enabled ? 'pending' : 'off'
let initialized = false
const listeners = new Set<() => void>()
function subscribe(listener: () => void) {
  listeners.add(listener)
  if (!initialized) {
    initialized = true
    value = assignBundleVariant() ?? 'off'
    if (value !== 'off') trackShopEvent('experiment_view', { experiment_id: BUNDLE_EXPERIMENT, experiment_variant: value })
    for (const notify of listeners) notify()
  }
  return () => { listeners.delete(listener) }
}
export function useBundleExperiment() {
  return useSyncExternalStore(subscribe, () => value, () => enabled ? 'pending' : 'off')
}
