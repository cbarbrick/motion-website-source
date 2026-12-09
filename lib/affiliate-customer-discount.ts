import type { Cart } from './types'
import { getRefCode, getReferralProof } from './referral-code'
const pending = new Map<string, Promise<string | null>>()

export async function affiliateCustomerDiscount(cart: Cart): Promise<string | null> {
  if (typeof document === 'undefined' || !document.cookie.includes('motion_ref_program=bixgrow_v1')) return null
  const code = getRefCode(), proof = getReferralProof()
  if (!code || !proof?.startsWith(code + '.') || !cart.lines.nodes.some(line => !line.sellingPlanAllocation)) return null
  const key = `${cart.id}:${proof}`
  let request = pending.get(key)
  if (!request) {
    request = fetch('/api/affiliate/customer-discount', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, proof, cartId: cart.id }) })
      .then(async response => { if (!response.ok) throw new Error('Unable to confirm affiliate savings.'); return (await response.json()).code as string | null })
      .catch(error => { pending.delete(key); throw error })
    if (pending.size > 20) pending.clear()
    pending.set(key, request)
  }
  return request
}
