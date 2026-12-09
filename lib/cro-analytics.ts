import { hasConsent, privatePath } from './privacy'

type ShopEvent = 'view_cart' | 'select_bundle' | 'select_delivery' | 'cart_upsell_added' | 'experiment_view' | 'experiment_checkout'
/** Only bounded product/experiment fields. No email, checkout URL, or cart token. */
export function trackShopEvent(event: ShopEvent, properties: Record<string, string | number | boolean>) {
  try {
    if (typeof window === 'undefined' || !hasConsent('analytics') || privatePath(window.location.pathname)) return
    const browser = window as unknown as { gtag?: (...args: unknown[]) => void; clarity?: (...args: unknown[]) => void }
    browser.gtag?.('event', event, properties)
    browser.clarity?.('event', event)
  } catch { /* Measurement must never block a shopping action. */ }
}
