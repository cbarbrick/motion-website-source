import { hasConsent, privatePath } from './privacy'
/* eslint-disable @typescript-eslint/no-explicit-any */
// Client-side Meta (Facebook) Pixel helpers.
//
// The base snippet in components/MetaPixel.tsx defines window.fbq synchronously (as a queue
// stub) the moment it runs, so these helpers can be called any time after the component mounts
// — calls made before fbevents.js finishes downloading are queued by the stub and flushed on
// load. Everything here is inert if the pixel isn't configured (window.fbq undefined), so it's
// safe to leave the calls in place before NEXT_PUBLIC_META_PIXEL_ID is set.
//
// Checkout & Purchase happen on the Shopify domain (headless storefront), NOT this site, so the
// Purchase event is fired by Shopify's native Meta integration using the SAME pixel id. Here we
// only cover the browsing funnel: PageView, ViewContent, AddToCart, InitiateCheckout.

function fbq(...args: any[]) {
  if (!hasConsent('marketing') || (typeof location !== 'undefined' && privatePath(location.pathname))) return
  if (typeof window === 'undefined') return
  const f = (window as any).fbq
  if (typeof f === 'function') {
    try { f(...args) } catch { /* best-effort tracking, never block the UI */ }
  }
}

export function fbTrack(event: string, params: Record<string, unknown> = {}) {
  fbq('track', event, params)
}

export interface FbProduct {
  id?: string
  name: string
  price: number
  quantity?: number
  value?: number
}

export function fbViewContent(p: FbProduct) {
  fbTrack('ViewContent', {
    content_type: 'product',
    content_ids: p.id ? [p.id] : undefined,
    content_name: p.name,
    value: p.value ?? p.price,
    currency: 'USD',
  })
}

export function fbAddToCart(p: FbProduct) {
  const qty = p.quantity ?? 1
  fbTrack('AddToCart', {
    content_type: 'product',
    content_ids: p.id ? [p.id] : undefined,
    content_name: p.name,
    contents: p.id ? [{ id: p.id, quantity: qty }] : undefined,
    value: p.value ?? p.price * qty,
    currency: 'USD',
  })
}

export function fbInitiateCheckout(input: {
  value: number
  numItems: number
  contentIds: string[]
  contents: { id: string; quantity: number }[]
}) {
  fbTrack('InitiateCheckout', {
    value: input.value,
    currency: 'USD',
    num_items: input.numItems,
    content_type: 'product',
    content_ids: input.contentIds,
    contents: input.contents,
  })
}
