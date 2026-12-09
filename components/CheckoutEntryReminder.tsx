'use client'

import { useEffect, useRef, type MouseEvent } from 'react'
import type { Cart } from '@/lib/types'
import type { CheckoutEntryReminderKind } from '@/lib/checkout-entry-reminder'
import { checkoutUrlForCart } from '@/lib/checkout-url'

export default function CheckoutEntryReminder({ kind, cart, checkoutBlocked, onBack, onChooseSubscription, onCheckout }: {
  kind: CheckoutEntryReminderKind; cart: Cart; checkoutBlocked: boolean;
  onBack: () => void; onChooseSubscription: (event: MouseEvent<HTMLAnchorElement>) => void;
  onCheckout: (event: MouseEvent<HTMLAnchorElement>) => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  const merchOnly = kind === 'merch-only'
  useEffect(() => { heading.current?.focus() }, [])

  return <>
    <button type="button" className="cart-close checkout-reminder-close" aria-label="Back to cart" onClick={onBack}>✕</button>
    <div className="checkout-reminder-scroll">
      <div className="checkout-reminder-prize">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/campaign/urus-vegas.webp" alt="MOTION Lamborghini Urus giveaway" width="600" height="400" />
      </div>
      <div className="checkout-reminder-copy">
        <h2 id="checkout-offer-title" ref={heading} tabIndex={-1}>
          {merchOnly ? 'Get entries with your merch.' : 'Subscriptions unlock purchase entries.'}
        </h2>
        <p className="checkout-reminder-lead">{merchOnly
          ? 'Add a MOTION pouch subscription so your qualifying merch and stickers count toward the Urus giveaway.'
          : 'Products bought with or after a paid MOTION subscription contribute to your estimated Urus entries.'}</p>
        <p className="checkout-reminder-subscriber">Already subscribed? Use your subscription email at checkout. No second subscription needed.</p>
        <details className="checkout-reminder-details">
          <summary>Subscription &amp; entry details</summary>
          <p>Subscriptions renew monthly until canceled. Review flavors, pricing, and renewal terms before adding. Skip or cancel anytime.</p>
          <p><a href="/win">Visit the giveaway page</a> and review all necessary rules and requirements for your entries to count. A purchase will not improve your chances of winning.</p>
        </details>
      </div>
    </div>
    <footer className="cart-foot checkout-reminder-foot">
      <a className="btn btn-primary btn-lg" href="/shop#choose-flavors" onClick={onChooseSubscription}>Choose a pouch subscription</a>
      <a className="checkout-reminder-skip" href={checkoutBlocked ? undefined : checkoutUrlForCart(cart)} aria-disabled={checkoutBlocked} onClick={onCheckout}>
        {merchOnly ? 'Continue with merch only' : 'Continue with one-time purchase'}
      </a>
      <p className="checkout-reminder-rules">No purchase necessary. <a href="/win/rules#mail" target="_blank" rel="noopener">Official rules &amp; free entry.</a></p>
    </footer>
  </>
}
