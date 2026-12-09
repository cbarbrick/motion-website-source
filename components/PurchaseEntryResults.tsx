import type { PurchaseEntryEstimate } from '@/lib/purchase-entry-estimate'

export default function PurchaseEntryResults({ estimate }: { estimate: Extract<PurchaseEntryEstimate, { status: 'available' }> }) {
  return <section aria-label="Estimated purchase entries">
    <div className="entry-metrics">
      <div><span>Your estimated purchase entries</span><strong>{estimate.entries.toLocaleString()}</strong><small>Based on your paid orders</small></div>
      <div><span>Eligible product spend</span><strong>${estimate.eligibleSpend.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong><small>{estimate.orderCount} qualifying {estimate.orderCount === 1 ? 'order' : 'orders'}</small></div>
    </div>
    <p className="support-feedback">These are estimated entries. <a href="/win">Visit the giveaway page</a> and review all necessary rules and requirements for your entries to count.</p>
    {estimate.rateBreakdown.length > 0 && <ul className="support-note" aria-label="Purchase entry rates">
      {estimate.rateBreakdown.map(rate => <li key={rate.entriesPerDollar}>
        {rate.entriesPerDollar} entries per $1: {rate.entries.toLocaleString()} estimated entries from {rate.orderCount} {rate.orderCount === 1 ? 'order' : 'orders'}
      </li>)}
    </ul>}
    <p className="support-note">{estimate.subscriberSince
      ? 'Includes your subscription and products bought with it or afterward during the giveaway. Each order uses its applicable promotional rate per whole eligible $1. Orders placed from November 2, 2026 at 5:40:27 p.m. Eastern earn an estimated 50 entries per $1; earlier orders keep their historical rates.'
      : 'A paid subscription is required for purchase entry estimates. Products bought before your first paid subscription are not included.'} After discounts and product refunds, before tax and shipping. Shipping protection and gift cards are excluded. Use the email on your order or Shopify customer profile.</p>
    <p className="entry-timestamp">Updated {new Date(estimate.updatedAt).toLocaleString()}. This purchase estimate does not include free, social or other bonus entries. Recorded giveaway entries are shown separately and are not added to this estimate.</p>
  </section>
}

