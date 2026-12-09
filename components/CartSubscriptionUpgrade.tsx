import type { Cart, Product } from '@/lib/types'
import { isPouchLine, subscriptionUpgrade, type SubscriptionUpgrade } from '@/lib/cart-subscription'

export default function CartSubscriptionUpgrade({ cart, product, loaded, disabled, busy, now, onUpgrade }: {
  cart: Cart; product: Product | null; loaded: boolean; disabled: boolean; busy: boolean; now: number;
  onUpgrade: (quote: SubscriptionUpgrade) => void;
}) {
  if (!cart.lines.nodes.some(line => isPouchLine(line) && !line.sellingPlanAllocation)) return null
  if (!loaded) return <p className="cart-note" role="status">Checking subscription options…</p>
  let quote: SubscriptionUpgrade | null = null
  let unavailable = 'Subscription options are unavailable. Refresh your cart to try again.'
  try { if (product) quote = subscriptionUpgrade(cart, product, now || undefined) }
  catch (error) { if (error instanceof Error) unavailable = error.message }
  const money = (cents: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: quote?.currency ?? 'USD' }).format(cents / 100)
  return <section className="cart-subscribe-upgrade" aria-label="Subscribe and save">
    {quote ? <>
      <button type="button" disabled={disabled} onClick={() => onUpgrade(quote!)} aria-describedby="cart-subscribe-terms">
        {busy ? 'Switching your cans…' : 'Subscribe & save'}
      </button>
      <p id="cart-subscribe-terms">Switch all {quote.count} one-time cans to monthly delivery. These cans renew at <strong>{money(quote.renewalCents)}/month</strong> until canceled. Skip or cancel anytime.</p>
      {quote.firstDeliveryCents !== null && <p>These cans are <strong>{money(quote.firstDeliveryCents)} for your first delivery</strong> with savings applied automatically. Shipping and taxes calculated at checkout.</p>}
      {quote.firstDeliveryCents === null && <p>Shipping and taxes calculated at checkout.</p>}
    </> : <><strong>Subscribe &amp; save</strong><p>{unavailable}</p></>}
  </section>
}
