import { CONSENT_EVENT, hasConsent, privatePath } from './privacy'
import { standardCheckoutUrl } from './checkout-url'
import type { Cart, CartLine, CartLineNode } from './types'
// Client-side Klaviyo onsite tracking helpers.
//
// Onsite tracking runs on the PUBLIC site ID (NEXT_PUBLIC_KLAVIYO_PUBLIC_KEY) via the
// klaviyo.js snippet — events auto-attribute to the visitor's Klaviyo onsite cookie/
// profile, which is what powers browse- and cart-abandonment flows. The private API
// key is server-only and is NOT used here.

type KlaviyoWindow = Window & {
  klaviyo?: { track?: (event: string, props: Record<string, unknown>) => unknown; identify?: (props: Record<string, unknown>) => unknown; push?: (command: unknown[]) => unknown }
  _klOnsite?: unknown[][]
}

// Use Klaviyo's documented pre-load queue. A slow script must not silently drop
// consented events after a six-second timer. Nothing is queued before consent.
function dispatch(command: ['track', string, Record<string, unknown>] | ['identify', Record<string, unknown>]) {
  try {
    if (typeof window === 'undefined' || !hasConsent('marketing') || privatePath(window.location.pathname)) return false
    const w = window as KlaviyoWindow
    const k = w.klaviyo
    if (command[0] === 'track' && typeof k?.track === 'function') settle(k.track(command[1], command[2]))
    else if (command[0] === 'identify' && typeof k?.identify === 'function') settle(k.identify(command[1]))
    else if (typeof k?.push === 'function') settle(k.push(command))
    else (w._klOnsite ??= []).push(command)
    return true
  } catch { return false }
}

// klaviyo.js track/identify return a promise that REJECTS when the request can't be sent
// (ad-blocker, or localhost not in the allowlist). Swallow it so it doesn't surface as an
// unhandled rejection ([object ProgressEvent]) — tracking is best-effort, never blocking.
function settle(result: unknown) {
  if (result && typeof (result as Promise<unknown>).catch === 'function') {
    ;(result as Promise<unknown>).catch(() => {})
  }
}

export function klTrack(event: string, props: Record<string, unknown> = {}) {
  return dispatch(['track', event, props])
}

export function klIdentify(props: Record<string, unknown>) {
  return dispatch(['identify', props])
}

// Fire a reliable server-side event via /api/klaviyo (uses the private key on the server).
// Use alongside klTrack on form submits so leads aren't lost to ad-blockers. Non-blocking;
// `keepalive` lets it complete even if the page navigates away.
export function klServerEvent(input: {
  event: string
  email: string
  properties?: Record<string, unknown>
  value?: number
  profile?: Record<string, unknown>
}) {
  if (typeof window === 'undefined' || !input.email || !hasConsent('marketing') || privatePath(location.pathname)) return
  // .catch() (not try/catch) — a failed fetch rejects asynchronously; this keeps it from
  // becoming an unhandled rejection. Non-blocking; onsite klTrack still captures it client-side.
  fetch('/api/klaviyo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
    keepalive: true,
  }).catch(() => {})
}

// Explicit email signup is separate from optional browsing/advertising consent.
// The server validates, rate-limits and chooses the permitted destination list.
type SignupInput = { email?: string; phone?: string; source?: string; company?: string }
async function subscribeProfile(input: SignupInput, channel: 'newsletter' | 'giveaway') {
  const response = await fetch('/api/giveaway/subscribe', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...input, channel, emailConsent: true, smsConsent: !!input.phone }),
  })
  const result = await response.json()
  if (!response.ok || !result.ok) throw new Error(result.error || 'Signup is unavailable. Please try again later.')
}
export const klSubscribe = (input: SignupInput) => subscribeProfile(input, 'newsletter')
export const klSubscribeGiveaway = (input: SignupInput) => subscribeProfile(input, 'giveaway')

export interface KlProduct {
  name: string
  id?: string
  price: number
  url: string
  image?: string
}

export function klViewedProduct(p: KlProduct) {
  return klTrack('Viewed Product', {
    ProductName: p.name,
    ProductID: shopifyNumericId(p.id),
    Name: p.name,
    Price: p.price,
    URL: absoluteUrl(p.url),
    ImageURL: absoluteUrl(p.image),
    Brand: 'MOTION',
    $value: p.price,
  })
}

// Track the product still being viewed when consent is granted. Do not replay
// visits to pages the visitor already left, or count unrelated consent updates.
export function observeKlaviyoProduct(product: KlProduct, sent = new Set<string>()) {
  const key = JSON.stringify([product.id ?? product.name, product.url])
  const track = () => { if (!sent.has(key) && klViewedProduct(product)) sent.add(key) }
  window.addEventListener(CONSENT_EVENT, track)
  track()
  return () => window.removeEventListener(CONSENT_EVENT, track)
}

function shopifyNumericId(id?: string) {
  return id?.replace(/^gid:\/\/shopify\/(?:Product|ProductVariant)\//, '')
}

function absoluteUrl(value?: string) {
  if (!value) return undefined
  try { return new URL(value, process.env.NEXT_PUBLIC_SITE_URL || 'https://www.motionpouches.com').toString() }
  catch { return undefined }
}

function cartItem(line: CartLineNode, quantity = line.quantity) {
  const handle = line.merchandise.product.handle
  const path = handle === 'motion-limitless-pouches' ? '/shop'
    : handle === 'motion-limitless-capsules-150ct' ? '/capsules'
      : handle ? `/swag/${handle}` : '/shop'
  const total = Number(line.cost.totalAmount?.amount ?? line.cost.subtotalAmount.amount)
  const price = line.quantity > 0 ? total / line.quantity : 0
  return {
    ProductID: shopifyNumericId(line.merchandise.product.id),
    VariantID: shopifyNumericId(line.merchandise.id),
    ProductName: line.merchandise.product.title,
    Variant: line.merchandise.title,
    Quantity: quantity, ItemPrice: price, RowTotal: Math.round(price * quantity * 100) / 100,
    ProductURL: absoluteUrl(path), ImageURL: absoluteUrl(line.merchandise.image?.url),
  }
}

export function klCartProperties(cart: Cart) {
  const items = cart.lines.nodes.map(line => cartItem(line))
  return {
    $value: Number(cart.cost.totalAmount.amount), Currency: cart.cost.totalAmount.currencyCode,
    CheckoutURL: standardCheckoutUrl(cart.checkoutUrl),
    ItemNames: items.map(item => item.ProductName), Items: items,
  }
}

// Emit one event per successful add action, with the complete recoverable cart.
// Where a before-snapshot is available, only report confirmed quantity increases.
export function klAddedCartItems(cart: Cart, requested: CartLine[], before?: Cart | null) {
  try {
    const items = requested.flatMap(request => {
      const matches = (line: CartLineNode) => line.merchandise.id === request.merchandiseId &&
        (line.sellingPlanAllocation?.sellingPlan.id ?? null) === (request.sellingPlanId ?? null)
      const lines = cart.lines.nodes.filter(matches)
      if (!lines.length) return []
      const previous = before?.lines.nodes.filter(matches).reduce((sum, line) => sum + line.quantity, 0) ?? 0
      const current = lines.reduce((sum, line) => sum + line.quantity, 0)
      const quantity = Math.min(request.quantity, current - previous)
      return quantity > 0 ? [cartItem(lines[0], quantity)] : []
    })
    const first = items[0]
    if (!first) return
    klTrack('Added to Cart', {
      ...klCartProperties(cart), Brand: 'MOTION', AddedItems: items,
      AddedItemProductName: first.ProductName, AddedItemProductID: first.ProductID,
      AddedItemVariantID: first.VariantID, AddedItemPrice: first.ItemPrice,
      AddedItemQuantity: first.Quantity, AddedItemURL: first.ProductURL,
      AddedItemImageURL: first.ImageURL,
    })
  } catch { /* Optional tracking must never change a successful cart operation. */ }
}
