'use client'

import Script from 'next/script'
import { usePathname } from 'next/navigation'
import { useLayoutEffect } from 'react'
import { googlePageView, stopGoogleAnalytics, validGoogleId } from '@/lib/web-analytics'

// Turn off Enhanced Measurement in this stream. Page views are sent explicitly.
const GA_ID = process.env.NEXT_PUBLIC_GA_ID || ''

export default function GoogleAnalytics() {
  const pathname = usePathname()
  useLayoutEffect(() => {
    try { googlePageView(GA_ID, pathname) } catch { /* Tracking cannot block the storefront. */ }
  }, [pathname])
  useLayoutEffect(() => () => stopGoogleAnalytics(GA_ID), [])
  if (!validGoogleId(GA_ID)) return null
  return <Script id="ga4-lib" strategy="afterInteractive"
    src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} />
}
