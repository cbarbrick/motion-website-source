import { hasConsent, privatePath } from './privacy'
/* eslint-disable @typescript-eslint/no-explicit-any */
// Client-side Snap Pixel helpers.
//
// The base snippet in components/SnapPixel.tsx defines window.snaptr synchronously (a queue stub),
// so these helpers can be called any time after it mounts — early calls are queued and flushed once
// scevent.min.js loads. Everything here is inert if the pixel isn't configured (snaptr undefined),
// so the calls are safe to leave in place before NEXT_PUBLIC_SNAP_PIXEL_ID is set.
//
// PURCHASE + SUBSCRIBE are NOT fired here — they happen on the Shopify checkout domain, which the
// headless site never sees. Those come from Shopify's Snapchat integration (same as Meta's Purchase).
//
// DO NOT add a client-side snapPurchase() to this file. There is no order-confirmation route on the
// headless site (checkout hands off via cart.checkoutUrl to Shopify's domain), so any client-side
// PURCHASE would have to fire on the checkout-button click instead — i.e. on every checkout ATTEMPT,
// not completed orders. That inflates conversions with abandoned carts AND double-counts against the
// Shopify integration, which already reports the real purchases. Keep PURCHASE on Shopify only.
//
// Reference — the canonical PURCHASE event Snapchat provides is fired for us by the Shopify Snap app
// (pixel e0659360-…, with hashed email/phone passed for matching). Recorded here for the team:
//   snaptr('track', 'PURCHASE', {
//     price, currency, transaction_id, item_ids: [...], item_category, number_items,
//     user_email, user_phone_number, user_hashed_email, user_hashed_phone_number, uuid_c1,
//   })
// Shopify populates all of these from the completed order — nothing to wire on the Next.js side.

function snap(...args: any[]) {
  if (!hasConsent('marketing') || (typeof location !== 'undefined' && privatePath(location.pathname))) return
  if (typeof window === 'undefined') return
  const s = (window as any).snaptr
  if (typeof s === 'function') {
    try { s(...args) } catch { /* best-effort tracking, never block the UI */ }
  }
}

export function snapTrack(event: string, params: Record<string, unknown> = {}) {
  // Drop undefined/null so we don't send empty INSERT placeholders.
  const clean: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null) clean[k] = v
  snap('track', event, clean)
}

const CURRENCY = 'USD'

export function snapViewContent(p: { price?: number; itemIds?: string[]; category?: string }) {
  snapTrack('VIEW_CONTENT', {
    price: p.price,
    currency: CURRENCY,
    item_ids: p.itemIds,
    item_category: p.category,
  })
}

export function snapAddCart(p: { price?: number; itemIds?: string[]; category?: string; numberItems?: number }) {
  snapTrack('ADD_CART', {
    price: p.price,
    currency: CURRENCY,
    item_ids: p.itemIds,
    item_category: p.category,
    number_items: p.numberItems,
  })
}

export function snapStartCheckout(p: { price?: number; itemIds?: string[]; numberItems?: number }) {
  snapTrack('START_CHECKOUT', {
    price: p.price,
    currency: CURRENCY,
    item_ids: p.itemIds,
    number_items: p.numberItems,
  })
}

export function snapSignUp(p: { email?: string; method?: string }) {
  snapTrack('SIGN_UP', {
    sign_up_method: p.method ?? 'email',
    user_email: p.email,
  })
}
