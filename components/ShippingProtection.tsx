import Link from 'next/link'

export default function ShippingProtection({ selected, disabled, busy, onChange }: {
  selected: boolean; disabled: boolean; busy: boolean; onChange: (selected: boolean) => void
}) {
  return <section className={`cart-protection${selected ? ' is-selected' : ''}`} aria-label="Shipping protection" aria-busy={busy}>
    <label className="cart-protection-choice">
      <svg className="cart-protection-icon" width="30" height="34" viewBox="0 0 30 34" fill="none" aria-hidden="true"><path d="M15 2 27 7v9c0 8-6 12-12 16C9 28 3 24 3 16V7L15 2Z" stroke="currentColor" strokeWidth="2" /><path d="m9 16 4 4 8-8" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
      <span className="cart-protection-copy"><strong>Shipping protection <b>· $5.99</b></strong><span>MOTION replaces lost, stolen, or damaged items.</span></span>
      <input type="checkbox" role="switch" aria-label="Add shipping protection for $5.99" checked={selected} disabled={disabled} onChange={event => onChange(event.target.checked)} />
    </label>
    <p>{busy ? 'Updating protection…' : selected ? 'Added for this order only. Does not renew.' : 'Optional. One charge for this order.'} <Link href="/shipping-protection" target="_blank" rel="noopener">Details</Link></p>
  </section>
}
