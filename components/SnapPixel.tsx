'use client'

import Script from 'next/script'
import { usePathname } from 'next/navigation'
import { useEffect, useRef } from 'react'

// Loads the Snap Pixel base snippet and fires PAGE_VIEW on every page. The inline snippet defines
// window.snaptr, calls init, and fires the FIRST PAGE_VIEW. The App Router navigates client-side
// (no full reload), so subsequent route changes wouldn't fire on their own — a usePathname effect
// fires PAGE_VIEW on each change, skipping the first run so the initial load isn't double-counted.
// Renders nothing if the pixel id isn't configured. Purchase/subscribe come from Shopify's Snapchat
// integration (checkout is off-site), so they're not fired here.
const PIXEL_ID = process.env.NEXT_PUBLIC_SNAP_PIXEL_ID

export default function SnapPixel() {
  const pathname = usePathname()
  const firstRun = useRef(true)

  useEffect(() => {
    if (!PIXEL_ID) return
    if (firstRun.current) { firstRun.current = false; return }
    const s = (window as unknown as { snaptr?: (...a: unknown[]) => void }).snaptr
    if (typeof s === 'function') s('track', 'PAGE_VIEW')
  }, [pathname])

  if (!PIXEL_ID) return null
  return (
    <Script id="snap-pixel" strategy="afterInteractive">
      {`(function(e,t,n){if(e.snaptr)return;var a=e.snaptr=function()
      {a.handleRequest?a.handleRequest.apply(a,arguments):a.queue.push(arguments)};
      a.queue=[];var s='script';r=t.createElement(s);r.async=!0;
      r.src=n;var u=t.getElementsByTagName(s)[0];
      u.parentNode.insertBefore(r,u);})(window,document,
      'https://sc-static.net/scevent.min.js');
      snaptr('init', '${PIXEL_ID}');
      snaptr('track', 'PAGE_VIEW');`}
    </Script>
  )
}
