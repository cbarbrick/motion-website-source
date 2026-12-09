import { sql } from './affiliate-db'
import { validStandardAcceptance } from './standard-affiliate'
import { getAgreement } from './athlete-contract-db'
import { CONTRACT_VERSION, inCommissionWindow, type ContractDetails } from './athlete-contract'
import { verifyReferralProof } from './contract-referral'
import type { OrderInput, CreditResult } from './affiliate-commissions'
export interface ContractLine { productId: string; quantity: number; price: number; discount: number; giftCard: boolean; excluded: boolean }
export function contractNetSales(lines: ContractLine[], products: string): number {
  const allowed = new Set(products.split(',').map(x => x.trim()))
  let basis = 0
  for (const line of lines) {
    if (line.giftCard || line.excluded || (products !== 'ALL' && !allowed.has(line.productId))) continue
    if (![line.quantity, line.price, line.discount].every(Number.isFinite) || line.quantity < 0 || line.price < 0 || line.discount < 0) throw new Error('Invalid order amounts.')
    basis += Math.max(0, line.quantity * line.price - line.discount)
  }
  return Math.round((basis + Number.EPSILON) * 100) / 100
}
export async function creditContractOrder(o: OrderInput, affiliate: Record<string, unknown>, byCode: boolean): Promise<CreditResult> {
  if (!sql) return { credited: false, reason: 'db_not_configured' }
  const agreement = await getAgreement(String(affiliate.id))
  if (affiliate.status !== 'approved' || !agreement?.activated_at || !(agreement.version === CONTRACT_VERSION ? agreement.company_signature : validStandardAcceptance(agreement)) || !agreement.athlete_signature || !['active', 'ended'].includes(String(agreement.state))) return { credited: false, reason: 'contract_not_active' }
  const orderAt = o.orderCreatedAt || ''
  if (!Number.isFinite(new Date(orderAt).getTime()) || !o.contractLines) throw new Error('Contract order metadata is missing.')
  if (o.sourceName !== 'web' || o.wholesale) return { credited: false, reason: 'not_eligible_storefront_order' }
  if (!byCode && !verifyReferralProof(o.refProof, String(affiliate.code), orderAt)) return { credited: false, reason: 'expired_or_unverified_referral' }
  const periods = await sql`SELECT starts_at, ends_at FROM affiliate_commission_periods WHERE agreement_id = ${String(agreement.id)}`
  if (!inCommissionWindow(orderAt, periods as { starts_at: string; ends_at: string | null }[])) return { credited: false, reason: 'outside_commission_period' }
  const canonical = (s: string) => { const [l, d] = s.trim().toLowerCase().replace('@googlemail.com','@gmail.com').split('@'); return `${d === 'gmail.com' ? l.split('+')[0].replaceAll('.','') : l.split('+')[0]}@${d}` }
  if (canonical(o.email) === canonical(String(affiliate.email))) return { credited: false, reason: 'self_purchase' }
  const basis = contractNetSales(o.contractLines, (agreement.details as ContractDetails).products)
  if (basis <= 0) return { credited: false, reason: 'no_eligible_products' }
  const amount = Math.round((basis * .15 + Number.EPSILON) * 100) / 100
  const result = await sql`INSERT INTO affiliate_commissions (shopify_order_id, affiliate_id, customer_email, kind, basis_amount, rate, amount, tier, is_renewal, status, approve_at, created_at)
    VALUES (${o.shopifyOrderId}, ${String(affiliate.id)}, ${o.email}, 'sale', ${basis}, 15, ${amount}, 'contract', false, 'approved', now(), ${orderAt}::timestamptz)
    ON CONFLICT (shopify_order_id, affiliate_id, kind) DO NOTHING RETURNING id`
  return { credited: result.length > 0, reason: result.length ? undefined : 'already_processed', creditedAffiliate: String(affiliate.id), rows: [{ kind: 'sale', affiliateId: String(affiliate.id), ratePct: 15, amount, tier: 'contract' }] }
}

// Build daily, with no threshold. Only completed calendar months enter a payment batch.
// Rows are locked and moved to queued atomically; only an explicit payment confirmation marks them paid.
export async function buildContractPayouts(now = new Date()) {
  if (!sql) return []
  return sql`WITH eligible AS MATERIALIZED (
    SELECT c.id, c.affiliate_id, c.amount, a.payout_method
    FROM affiliate_commissions c JOIN affiliates a ON a.id = c.affiliate_id
    WHERE a.program_version = 'athlete_15_v1' AND a.w9_on_file AND a.payout_method IN ('paypal', 'bank') AND NULLIF(TRIM(a.payout_email), '') IS NOT NULL
      AND c.status = 'approved' AND c.payout_id IS NULL
      AND c.created_at < date_trunc('month', ${now.toISOString()}::timestamptz AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
      AND NOT EXISTS (SELECT 1 FROM affiliate_fraud_flags f WHERE f.shopify_order_id = c.shopify_order_id AND f.status = 'open')
    FOR UPDATE OF c SKIP LOCKED
  ), batches AS (
    INSERT INTO affiliate_payouts (affiliate_id, period, amount, status, method)
    SELECT affiliate_id, ${now.toISOString().slice(0,7)}, ROUND(SUM(amount), 2), 'pending', MAX(payout_method)
    FROM eligible GROUP BY affiliate_id HAVING SUM(amount) > 0 RETURNING id, affiliate_id, amount
  ), allocated AS (
    UPDATE affiliate_commissions c SET status = 'queued', payout_id = b.id
    FROM eligible e JOIN batches b ON b.affiliate_id = e.affiliate_id WHERE c.id = e.id RETURNING c.id
  ) SELECT * FROM batches`
}

// Paid commissions require reconciliation, rather than an automatic clawback.
// Refunds after final settlement are not recovered under the supplied agreement.
export async function reverseContractOrder(input: { shopifyOrderId: string; shopifyRefundId: string; contractLines?: ContractLine[] }): Promise<number> {
  if (!sql) return 0
  const rows = await sql`SELECT c.id, c.affiliate_id, c.basis_amount, g.details FROM affiliate_commissions c
    JOIN affiliates a ON a.id = c.affiliate_id JOIN affiliate_agreements g ON g.affiliate_id = a.id
    WHERE c.shopify_order_id = ${input.shopifyOrderId} AND a.program_version = 'athlete_15_v1' AND c.status <> 'reversed'`
  let count = 0
  for (const row of rows) {
    const cancelled = input.shopifyRefundId === 'cancel:' + input.shopifyOrderId
    if (!cancelled && (!input.contractLines || input.contractLines.some(l => !l.productId))) throw new Error('Refund product IDs are required to reconcile contract commissions.')
    const amount = cancelled ? Number(row.basis_amount) : contractNetSales(input.contractLines!, (row.details as ContractDetails).products)
    if (!amount) continue
    const result = await sql`WITH locked AS MATERIALIZED (
      SELECT c.id, c.affiliate_id, c.payout_id, c.status, c.amount,
        LEAST(c.amount, ROUND(LEAST(c.basis_amount, ${amount}::numeric) * c.rate / 100, 2)) AS reduction
      FROM affiliate_commissions c WHERE c.id = ${Number(row.id)} FOR UPDATE
    ), accepted AS (
      INSERT INTO affiliate_refund_adjustments (shopify_refund_id, commission_id, refunded_product_amount)
      SELECT ${input.shopifyRefundId}, id, ${amount} FROM locked
      ON CONFLICT DO NOTHING RETURNING commission_id
    ), changed AS (
      UPDATE affiliate_commissions c SET amount = c.amount - l.reduction,
        status = CASE WHEN c.amount - l.reduction = 0 THEN 'reversed' ELSE c.status END,
        reversed_at = CASE WHEN c.amount - l.reduction = 0 THEN now() ELSE c.reversed_at END
      FROM locked l JOIN accepted a ON a.commission_id = l.id WHERE c.id = l.id AND c.status IN ('approved', 'queued')
      RETURNING c.id, l.payout_id, l.reduction
    ), batch AS (
      UPDATE affiliate_payouts p SET amount = GREATEST(0, p.amount - c.reduction)
      FROM changed c WHERE p.id = c.payout_id AND p.status = 'pending' RETURNING p.id
    ), review AS (
      INSERT INTO affiliate_refund_reviews (refund_id, commission_id, affiliate_id, amount, reason)
      SELECT ${input.shopifyRefundId}, l.id, l.affiliate_id, l.reduction, 'Paid commission: review final settlement and contract recovery rules before any adjustment.'
      FROM locked l JOIN accepted a ON a.commission_id = l.id WHERE l.status = 'paid' ON CONFLICT DO NOTHING RETURNING commission_id
    ) SELECT id FROM changed UNION ALL SELECT commission_id AS id FROM review`
    count += result.length
  }
  return count
}
