import { MOTION_ACCOUNT_URL, SUPPORT_INLINE_ORDERS_ENABLED } from '@/lib/support-links'
import OrderLookup from './OrderLookup'

export default function OrderTracking({ showAmounts = false }: { showAmounts?: boolean }) {
  return <div className="support-tracking">
    {SUPPORT_INLINE_ORDERS_ENABLED && <>
      <OrderLookup />
      <p className="support-note">{showAmounts ? 'Need a full receipt or an older order? Your Shopify account has your purchase history.' : 'Need an older order or more details? Open your Shopify account and select the order.'}</p>
    </>}
    <a className="btn btn-primary" href={MOTION_ACCOUNT_URL} target="_blank" rel="noopener noreferrer">{showAmounts ? 'View my orders and receipts' : 'View my orders and tracking'}</a>
    {showAmounts ? <p className="support-note support-fine">For a charge you don&rsquo;t recognize or a missing receipt, contact the team with your order number. Please don&rsquo;t send card details.</p> : <p className="support-note support-fine">You can also use &ldquo;View order status&rdquo; in your order email or &ldquo;Track your shipment&rdquo; in your shipping email. Tracking appears when a shipment has been created.</p>}
  </div>
}
