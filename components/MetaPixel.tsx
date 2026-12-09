'use client'

import Script from 'next/script'
import { usePathname } from 'next/navigation'
import { useEffect, useRef } from 'react'

// Loads the Meta (Facebook) Pixel base snippet and fires PageView on every page.
//
// The inline snippet defines window.fbq, calls init, and fires the FIRST PageView. Because the
// App Router navigates client-side (no full reload), subsequent route changes wouldn't fire a
// PageView on their own — so we also fire one from a usePathname effect, skipping the first run
// so the initial load isn't double-counted. Renders nothing if the pixel id isn't configured.
const PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID

export default function MetaPixel() {
  const pathname = usePathname()
  const firstRun = useRef(true)

  useEffect(() => {
    if (!PIXEL_ID) return
    // The base snippet already fired PageView on init; skip the mount-time effect run.
    if (firstRun.current) { firstRun.current = false; return }
    const f = (window as unknown as { fbq?: (...a: unknown[]) => void }).fbq
    if (typeof f === 'function') f('track', 'PageView')
  }, [pathname])

  if (!PIXEL_ID) return null
  return (
    <Script id="meta-pixel" strategy="afterInteractive" onReady={() => { window.dispatchEvent(new Event('motion:meta-ready')) }}>
      {`!function(f,b,e,v,n,t,s)
      {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
      n.callMethod.apply(n,arguments):n.queue.push(arguments)};
      if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
      n.queue=[];t=b.createElement(e);t.async=!0;
      t.src=v;s=b.getElementsByTagName(e)[0];
      s.parentNode.insertBefore(t,s)}(window, document,'script',
      'https://connect.facebook.net/en_US/fbevents.js');
      fbq('init', '${PIXEL_ID}');
      fbq('track', 'PageView');`}
    </Script>
  )
}
