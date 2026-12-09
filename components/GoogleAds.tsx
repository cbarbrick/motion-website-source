'use client'

import Script from 'next/script'
import { usePathname } from 'next/navigation'
import { useLayoutEffect } from 'react'
import { googleAdsPageView, stopGoogleAds, validGoogleAdsId } from '@/lib/web-analytics'

// Google Ads tag. Rendered only with marketing consent; shares the GA4 gtag queue.
const ADS_ID = process.env.NEXT_PUBLIC_GOOGLE_ADS_ID || ''

export default function GoogleAds() {
  const pathname = usePathname()
  useLayoutEffect(() => {
    try { googleAdsPageView(ADS_ID, pathname) } catch { /* Tracking cannot block the storefront. */ }
  }, [pathname])
  useLayoutEffect(() => () => stopGoogleAds(ADS_ID), [])
  if (!validGoogleAdsId(ADS_ID)) return null
  return <Script id="google-ads-lib" strategy="afterInteractive"
    src={`https://www.googletagmanager.com/gtag/js?id=${ADS_ID}`} />
}
