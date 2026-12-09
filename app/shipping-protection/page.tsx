import Link from 'next/link'
import LegalPage from '@/components/LegalPage'
import { pageMetadata } from '@/lib/site'

export const metadata = pageMetadata('/shipping-protection', {
  title: 'MOTION Shipping Protection',
  description: 'Optional $5.99 shipment replacement protection from MOTION for lost, stolen, or damaged items.',
})

export default function ShippingProtectionPage() {
  return <LegalPage title="Protect your shipment" intro="Optional replacement protection from MOTION. $5.99 per order." html="">
    <section><h2>What’s covered</h2>
      <p>When you add shipping protection, MOTION provides replacements for items in your order that are lost, stolen, or damaged during shipping. MOTION handles your request directly.</p>
    </section>
    <section><h2>One order. One charge.</h2>
      <p>Protection is optional and is only added when you select it. The $5.99 fee covers shipments for that order, including items shipped separately. It does not renew with a subscription or cover future subscription orders.</p>
      <p>You can remove protection from your cart before checkout. Shipping protection does not earn giveaway entries.</p>
    </section>
    <section><h2>Need a replacement?</h2>
      <p><Link href="/support">Contact MOTION Customer Support</Link> with your order number and a description of what happened. For damaged items, keep the packaging and include photos if available. Our team will review your order and help arrange your replacement.</p>
      <p>Your regular order support and return options remain available whether or not you add protection.</p>
    </section>
  </LegalPage>
}
