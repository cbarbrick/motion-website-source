'use client'

import { useEffect, useRef } from 'react'
import { observeKlaviyoProduct, type KlProduct } from '@/lib/klaviyo'
import { fbViewContent } from '@/lib/meta-pixel'
import { snapViewContent } from '@/lib/snap-pixel'
import { CONSENT_EVENT, hasConsent } from '@/lib/privacy'

// Records the current product once consent and the existing pixel are ready.
export default function KlaviyoViewedProduct(props: KlProduct) {
  const { name, id, price, url, image } = props
  const sent = useRef(new Set<string>())
  const pixelSent = useRef(false)
  useEffect(() => observeKlaviyoProduct({ name, id, price, url, image }, sent.current), [name, id, price, url, image])
  useEffect(() => {
    const track = () => {
      if (pixelSent.current || !hasConsent('marketing')) return
      const browser = window as Window & { fbq?: unknown }
      if (typeof browser.fbq !== 'function') return
      pixelSent.current = true
      fbViewContent({ id, name, price })
    }
    track()
    window.addEventListener(CONSENT_EVENT, track)
    window.addEventListener('motion:meta-ready', track)
    return () => {
      window.removeEventListener(CONSENT_EVENT, track)
      window.removeEventListener('motion:meta-ready', track)
    }
  }, [id, name, price])
  useEffect(() => {
    snapViewContent({ price, itemIds: id ? [id] : undefined })
    // Keep the existing Snap view-on-entry behavior independent of Meta setup.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return null
}
