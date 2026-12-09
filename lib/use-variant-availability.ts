'use client'

import { useEffect, useMemo, useState } from 'react'
import type { ProductVariant } from './types'
import { AVAILABILITY_EVENT, getVariantAvailability } from './shopify'

/** Refresh open purchase controls without changing the shopper's selected options. */
export function useVariantAvailability(variants: ProductVariant[] | undefined) {
  const [availability, setAvailability] = useState<Record<string, boolean>>({})
  const ids = JSON.stringify(variants?.map(variant => variant.id) ?? [])
  useEffect(() => {
    const variantIds: string[] = JSON.parse(ids)
    if (!variantIds.length) return
    const onAvailability = (event: Event) => {
      const rows = (event as CustomEvent<Record<string, boolean>>).detail
      const relevant = Object.fromEntries(variantIds.filter(id => typeof rows?.[id] === 'boolean').map(id => [id, rows[id]]))
      if (Object.keys(relevant).length) setAvailability(current => ({ ...current, ...relevant }))
    }
    const refresh = () => {
      if (document.visibilityState !== 'hidden') void getVariantAvailability(variantIds).catch(() => {})
    }
    window.addEventListener(AVAILABILITY_EVENT, onAvailability)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    const timer = window.setInterval(refresh, 60_000)
    refresh()
    return () => {
      window.removeEventListener(AVAILABILITY_EVENT, onAvailability)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
      window.clearInterval(timer)
    }
  }, [ids])
  return useMemo(() => variants?.map(variant => ({ ...variant, availableForSale: availability[variant.id] ?? variant.availableForSale })), [variants, availability])
}
