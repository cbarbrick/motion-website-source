'use client'

import Script from 'next/script'
import { useEffect } from 'react'

// Loads the Klaviyo onsite snippet: enables Active on Site, onsite forms/popups, and
// the client-side track/identify calls in lib/klaviyo.ts. Uses the public site ID
// only (safe to expose). Renders nothing if the key isn't configured.
export default function KlaviyoTracking() {
  const companyId = process.env.NEXT_PUBLIC_KLAVIYO_PUBLIC_KEY

  // klaviyo.js sends its requests via XMLHttpRequest. When one can't complete (ad-blocker, or
  // a host not in the Klaviyo allowlist — e.g. localhost in dev), the SDK rejects an INTERNAL
  // promise with a ProgressEvent we can't attach .catch() to. That surfaces as the Next dev
  // overlay "[object ProgressEvent]". Onsite tracking is best-effort and must never block the
  // UI, so swallow ONLY ProgressEvent rejections (always XHR network failures).
  useEffect(() => {
    const onRej = (e: PromiseRejectionEvent) => {
      const r = e.reason as { constructor?: { name?: string } } | undefined
      const isProgress =
        (typeof ProgressEvent !== 'undefined' && r instanceof ProgressEvent) ||
        r?.constructor?.name === 'ProgressEvent'
      if (isProgress) e.preventDefault()
    }
    window.addEventListener('unhandledrejection', onRej)
    return () => window.removeEventListener('unhandledrejection', onRej)
  }, [])

  if (!companyId) return null
  return (
    <Script
      id="klaviyo-onsite"
      strategy="afterInteractive"
      src={`https://static.klaviyo.com/onsite/js/klaviyo.js?company_id=${companyId}`}
    />
  )
}
