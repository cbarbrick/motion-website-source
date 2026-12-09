/** Show each offer kind once per cart in this tab, even after returning from Shopify. */
export function claimCheckoutOffer(cartId: string, seen: Set<string>, kind = 'merch-upsell'): boolean {
  const id = cartId.split('?')[0]
  const identity = `${kind}:${id}`
  if (seen.has(identity)) return false
  const key = kind === 'merch-upsell' ? `motion_checkout_offer_v1:${id}` : `motion_checkout_reminder_v1:${identity}`
  try {
    if (sessionStorage.getItem(key) === '1') { seen.add(identity); return false }
  } catch { /* Private browsing still uses the in-memory guard. */ }
  seen.add(identity)
  try { sessionStorage.setItem(key, '1') } catch { /* Optional persistence. */ }
  return true
}
