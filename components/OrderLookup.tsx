'use client'

import { useEffect, useRef, useState } from 'react'
import type { OrderMoney, SupportOrderSummary } from '@/lib/support-shopify'
import SupportEmailVerification from './SupportEmailVerification'
import { fetchSupportJson } from '@/lib/support-client'

const statusLabel = (value: string) => value.toLowerCase().replaceAll('_', ' ')
const moneyLabel = (value: OrderMoney) => new Intl.NumberFormat('en-US', { style: 'currency', currency: value.currency }).format(Number(value.amount))

export default function OrderLookup() {
  const [summary, setSummary] = useState<Extract<SupportOrderSummary, { status: 'available' }> | null>(null)
  const [account, setAccount] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [needsSignIn, setNeedsSignIn] = useState(false)
  const active = useRef<AbortController | null>(null)
  const pending = useRef(false)

  useEffect(() => {
    const clear = () => {
      active.current?.abort(); active.current = null; pending.current = false
      setSummary(null); setAccount(''); setError(''); setBusy(false); setNeedsSignIn(false)
    }
    window.addEventListener('motion:support-session-change', clear)
    return () => { active.current?.abort(); window.removeEventListener('motion:support-session-change', clear) }
  }, [])

  async function request() {
    if (pending.current) return
    pending.current = true
    const controller = new AbortController()
    active.current = controller
    setBusy(true); setError(''); setSummary(null); setAccount('')
    try {
      const { response, data: body } = await fetchSupportJson('/api/support/orders', {
        method: 'GET', cache: 'no-store', signal: controller.signal,
      })
      if (controller.signal.aborted) return
      if (response.status === 401) { setNeedsSignIn(true); return }
      if (!response.ok) throw new Error(typeof body.error === 'string' ? body.error : 'Order support is temporarily unavailable.')
      const orders = body.summary as SupportOrderSummary | undefined
      if (body.ok !== true || orders?.status !== 'available' || typeof body.accountLabel !== 'string') throw new Error('Orders could not be loaded.')
      setNeedsSignIn(false); setSummary(orders); setAccount(body.accountLabel)
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof Error ? e.message : 'Order support is temporarily unavailable.')
    } finally {
      if (!controller.signal.aborted) { pending.current = false; active.current = null; setBusy(false) }
    }
  }

  async function signOut() {
    if (pending.current) return
    pending.current = true; setBusy(true); setError('')
    const controller = new AbortController()
    active.current = controller
    try {
      const { response, data } = await fetchSupportJson('/api/support/auth/logout', { method: 'POST', signal: controller.signal })
      if (controller.signal.aborted) return
      if (!response.ok || data.ok !== true) throw new Error('Couldn’t sign out. Please try again.')
      window.dispatchEvent(new CustomEvent('motion:support-session-change', { detail: { signedIn: false } }))
      setNeedsSignIn(true)
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof Error ? e.message : 'Couldn’t sign out. Please try again.')
    } finally {
      if (!controller.signal.aborted) { pending.current = false; active.current = null; setBusy(false) }
    }
  }

  return <div className="support-order-lookup" aria-busy={busy}>
    <button type="button" className="btn btn-primary" disabled={busy} hidden={needsSignIn} onClick={() => void request()}>{busy ? 'Please wait…' : summary ? 'Refresh recent orders' : 'Load my recent orders here'}</button>
    {needsSignIn && <SupportEmailVerification onVerified={() => void request()} />}
    {error && <p className="support-feedback support-feedback-error" role="alert">{error}</p>}
    {summary && <div className="support-orders" aria-live="polite">
      <p className="support-note support-fine">Orders for <strong>{account}</strong></p>
      <button type="button" className="support-text-button" disabled={busy} onClick={() => void signOut()}>Sign out or use another email</button>
      {summary.orders.length === 0 && <p className="support-feedback">No matching orders were returned for this email in the last 60 days. Check your Shopify account for older orders or contact the team.</p>}
      {summary.orders.map(order => <article className="support-order" key={order.id}>
        <div className="support-order-heading"><strong>{order.number}</strong><time dateTime={order.createdAt}>{new Date(order.createdAt).toLocaleDateString()}</time></div>
        <p className="support-order-status">{order.cancelled ? 'Cancelled · ' : ''}{statusLabel(order.paymentStatus)} · {statusLabel(order.fulfillmentStatus)}</p>
        <dl><div><dt>Order total</dt><dd>{moneyLabel(order.total)}</dd></div><div><dt>Payments received</dt><dd>{moneyLabel(order.received)}</dd></div><div><dt>Refunded</dt><dd>{moneyLabel(order.refunded)}</dd></div></dl>
        {order.shipments.length === 0 && <p className="support-note support-fine">No shipment information has been returned for this order yet.</p>}
        {order.shipments.map((shipment, index) => <div className="support-shipment" key={index}><strong>Shipment {index + 1}: {statusLabel(shipment.status)}</strong>{shipment.tracking.map((tracking, item) => <div key={item}><span>{tracking.company}{tracking.number ? ` · ${tracking.number}` : ''}</span>{tracking.url && <a href={tracking.url} target="_blank" rel="noopener noreferrer">Track shipment</a>}</div>)}</div>)}
      </article>)}
      <p className="support-note support-fine">Up to 5 recent orders from the last 60 days. {summary.hasMore ? 'More orders are available in your Shopify account. ' : ''}Payments received are shown before refunds; refunds are listed separately. Retrieved {new Date(summary.updatedAt).toLocaleString()}.</p>
    </div>}
  </div>
}
