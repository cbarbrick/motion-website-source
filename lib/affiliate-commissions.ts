import { verifyReferralProof } from './contract-referral'
import { reverseContractOrder, creditContractOrder, type ContractLine } from './contract-commissions'
// ── MOTION Affiliate commission engine (Phase 4) ──
// Credits paid orders to affiliates: attribution (code > cart tag > lifetime lock), the
// new-customer rule, tier commission + 2-level recruiting overrides, lifetime customer lock, and
// proportional refund reversal. Driven entirely by the editable `affiliate_settings` rows.
//
// This module and its webhooks are SEPARATE from the giveaway ledger — they never read or write
// the giveaway tables. The pure functions (money math) carry no DB and are unit-tested directly.

import { sql, getAffiliateByCode, getAffiliateSettings, ensureAffiliateSchema } from './affiliate-db'
import { raiseFlag } from './affiliate-fraud'
import { sendOnce } from './affiliate-notify'
import { firstSaleEmail } from './affiliate-email'

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100
}

// All 28 exported BixGrow commissions reconcile with rounding each discounted
// line separately, including the two orders that differ from subtotal rounding.
export function bixgrowCommissionAmount(lines: ContractLine[] | undefined, subtotal: number, rate: number): number {
  if (!lines?.length || !Number.isFinite(subtotal) || !Number.isFinite(rate) || subtotal < 0 || rate < 0 || rate > 100) throw new Error('BixGrow order line amounts are required.')
  let basisCents = 0
  let commissionCents = 0
  for (const line of lines) {
    if (![line.quantity, line.price, line.discount].every(Number.isFinite) || line.quantity < 0 || line.price < 0 || line.discount < 0) throw new Error('Invalid BixGrow order amounts.')
    const cents = Math.round((Math.max(0, line.quantity * line.price - line.discount) + Number.EPSILON) * 100)
    basisCents += cents
    commissionCents += Math.round(cents * rate / 100 + Number.EPSILON)
  }
  if (Math.abs(basisCents - Math.round(subtotal * 100)) > 1) throw new Error('BixGrow line totals do not match the order subtotal.')
  return commissionCents / 100
}

// ── settings shapes (seeded in DEFAULT_SETTINGS) ──
export interface Tier { key: string; label: string; min: number; rate: number }
export interface ProgramSettings {
  tiers: Tier[]
  overrides: { l1: number; l2: number }
  windows: { cookie_days: number; pending_days: number; renewal_months: number }
  payout: { min: number; day: number }
  customer_discount: { pct: number; first_order_only: boolean; new_customers_only: boolean }
}

export const FALLBACK_SETTINGS: ProgramSettings = {
  tiers: [
    { key: 'motion', label: 'Motion', min: 0, rate: 15 },
    { key: 'momentum', label: 'Momentum', min: 500, rate: 15 },
    { key: 'velocity', label: 'Velocity', min: 2500, rate: 15 },
    { key: 'limitless', label: 'Limitless', min: 10000, rate: 15 },
  ],
  overrides: { l1: 0, l2: 0 },
  windows: { cookie_days: 30, pending_days: 30, renewal_months: 12 },
  payout: { min: 25, day: 15 },
  customer_discount: { pct: 15, first_order_only: true, new_customers_only: true },
}

// The rate an affiliate earns on their OWN sales: an explicit custom_rate overrides the tier.
export function resolveSaleRate(
  affiliate: { tier?: string | null; custom_rate?: number | string | null },
  settings: ProgramSettings,
): number {
  if (affiliate.custom_rate != null && affiliate.custom_rate !== '') {
    const r = Number(affiliate.custom_rate)
    if (Number.isFinite(r)) return r === 10 ? 10 : r > 0 ? 15 : 0
  }
  const tier = settings.tiers.find((t) => t.key === affiliate.tier) ?? settings.tiers[0]
  return tier?.rate === 10 ? 10 : tier && tier.rate > 0 ? 15 : 0
}

// One inbox, many spellings: ignore case, "+tag" aliases, and (for Gmail) dots, so
// casey+motion@gmail.com and c.asey@gmail.com are both recognised as casey@gmail.com.
export function canonicalEmail(raw: string): string {
  const e = (raw || '').trim().toLowerCase()
  const at = e.lastIndexOf('@')
  if (at < 1) return e
  let local = e.slice(0, at).split('+')[0]
  let domain = e.slice(at + 1)
  if (domain === 'googlemail.com') domain = 'gmail.com'
  if (domain === 'gmail.com') local = local.replace(/\./g, '')
  return `${local}@${domain}`
}
export const sameInbox = (a: string, b: string) => !!a && !!b && canonicalEmail(a) === canonicalEmail(b)

export type CommissionKind = 'sale' | 'override_l1' | 'override_l2'
export interface CommissionRow {
  kind: CommissionKind
  affiliateId: string
  ratePct: number
  amount: number
  tier?: string | null
}

// PURE: given the credited affiliate + recruiter chain + basis, produce the commission rows.
// recruiterId = the credited affiliate's direct recruiter (L1); grandRecruiterId = the recruiter's
// recruiter (L2). Overrides are paid by MOTION on top and never reduce the seller's commission.
export function buildCommissionRows(input: {
  basis: number
  saleRatePct: number
  tier?: string | null
  creditedAffiliateId: string
  recruiterId?: string | null
  grandRecruiterId?: string | null
  overrides: { l1: number; l2: number }
}): CommissionRow[] {
  const basis = Math.max(0, input.basis)
  const rows: CommissionRow[] = [
    {
      kind: 'sale',
      affiliateId: input.creditedAffiliateId,
      ratePct: input.saleRatePct,
      amount: round2((basis * input.saleRatePct) / 100),
      tier: input.tier ?? null,
    },
  ]
  // No self-override: if the recruiter chain loops back to the seller, skip that leg.
  if (input.recruiterId && input.recruiterId !== input.creditedAffiliateId) {
    rows.push({
      kind: 'override_l1',
      affiliateId: input.recruiterId,
      ratePct: input.overrides.l1,
      amount: round2((basis * input.overrides.l1) / 100),
    })
  }
  if (
    input.grandRecruiterId &&
    input.grandRecruiterId !== input.creditedAffiliateId &&
    input.grandRecruiterId !== input.recruiterId
  ) {
    rows.push({
      kind: 'override_l2',
      affiliateId: input.grandRecruiterId,
      ratePct: input.overrides.l2,
      amount: round2((basis * input.overrides.l2) / 100),
    })
  }
  return rows.filter((r) => r.amount > 0)
}

// ── DB helpers ──
async function getAffiliateById(id: string) {
  if (!sql) return null
  const rows = await sql`SELECT * FROM affiliates WHERE id = ${id}`
  return (rows as Record<string, unknown>[])[0] ?? null
}

async function getCustomerLock(email: string) {
  if (!sql) return null
  const rows = await sql`SELECT * FROM affiliate_customer_locks WHERE email = ${email.trim().toLowerCase()}`
  return (rows as Record<string, unknown>[])[0] ?? null
}

async function loadSettings(): Promise<ProgramSettings> {
  const raw = (await getAffiliateSettings()) as Partial<ProgramSettings>
  return {
    tiers: raw.tiers ?? FALLBACK_SETTINGS.tiers,
    overrides: raw.overrides ?? FALLBACK_SETTINGS.overrides,
    windows: raw.windows ?? FALLBACK_SETTINGS.windows,
    payout: raw.payout ?? FALLBACK_SETTINGS.payout,
    customer_discount: raw.customer_discount ?? FALLBACK_SETTINGS.customer_discount,
  }
}

// ── order input (normalized from the Shopify webhook payload) ──
export interface OrderInput {
  event?: 'created' | 'paid'
  googleAdsReferral?: boolean
  orderCreatedAt?: string
  sourceName?: string
  wholesale?: boolean
  refProof?: string
  contractLines?: ContractLine[]
  shopifyOrderId: string
  email: string
  discountCodes: string[] // codes applied to the order (uppercased)
  refCode: string | null // motion_ref note attribute (uppercased) or null
  productSubtotal: number // after discounts, pre-tax/shipping
  ordersCount: number // customer's lifetime order count incl. this one (0 if unknown/guest)
  isSubscription: boolean
  itemCount?: number // total units on the order (used to log partner-price orders)
  customerLastName?: string // billing/customer last name (fraud check only; never stored)
}

export interface CreditResult {
  credited: boolean
  reason?: string
  creditedAffiliate?: string
  isRenewal?: boolean
  rows?: CommissionRow[]
}

// Credit a paid order. Idempotent: webhook retries re-insert the same rows via ON CONFLICT DO
// NOTHING, and a second call returns { credited:false, reason:'already_processed' }.
export async function creditOrder(o: OrderInput): Promise<CreditResult> {
  const result = await creditOrderCore(o)
  if (sql) {
    // Shopify does not guarantee event order. A refund received before the
    // creation/payment event is retained and applied as soon as its ledger exists.
    const refunds = await sql`SELECT * FROM affiliate_refund_events WHERE shopify_order_id = ${o.shopifyOrderId} ORDER BY received_at, shopify_refund_id`
    for (const refund of refunds) await reverseOrder({ shopifyOrderId: o.shopifyOrderId, shopifyRefundId: String(refund.shopify_refund_id), refundedProductAmount: Number(refund.product_amount), contractLines: (refund.lines as ContractLine[] | null) ?? undefined })
  }
  return result
}
async function creditOrderCore(o: OrderInput): Promise<CreditResult> {
  if (!sql) return { credited: false, reason: 'db_not_configured' }
  await ensureAffiliateSchema()
  if ((await sql`SELECT 1 FROM affiliate_order_cancellations WHERE shopify_order_id = ${o.shopifyOrderId}`).length) return { credited: false, reason: 'order_cancelled' }
  const email = o.email.trim().toLowerCase()
  if (!email) return { credited: false, reason: 'no_email' }

  // Partner-price ("stash") orders are a partner buying their own product in the portal shop.
  // They never earn commission or count toward a tier; log them for the monthly can cap.
  for (const code of o.discountCodes) {
    const owner = (await sql`SELECT id FROM affiliates WHERE stash_code = ${code}`) as { id: string }[]
    if (owner[0]) {
      await sql`
        INSERT INTO affiliate_stash_orders (shopify_order_id, affiliate_id, cans)
        VALUES (${o.shopifyOrderId}, ${owner[0].id}, ${Math.max(0, Math.round(o.itemCount ?? 0))})
        ON CONFLICT (shopify_order_id) DO NOTHING
      `
      return { credited: false, reason: 'partner_stash_order' }
    }
  }

  // A current valid code takes priority over the clicked link for the signed 15% program.
  let currentReferral: Record<string, unknown> | null = null
  let byCode = false
  for (const code of o.discountCodes) {
    const candidate = await getAffiliateByCode(code)
    if (candidate?.status === 'approved') { currentReferral = candidate; byCode = true; break }
  }
  if (!currentReferral && o.refCode) currentReferral = await getAffiliateByCode(o.refCode)
  if (currentReferral?.program_version === 'athlete_15_v1') return o.event === 'created' ? { credited: false, reason: 'contract_requires_paid_order' } : creditContractOrder(o, currentReferral, byCode)
  const settings = await loadSettings()

  // 1. Who is this order credited to?
  const lock = await getCustomerLock(email)
  let creditedAffiliateRow: Record<string, unknown> | null = null
  let isRenewal = false

  if (lock) {
    // Lifetime lock wins for a returning customer. Only credit within the renewal window.
    const lockedAt = new Date((lock.locked_at as string) ?? Date.now())
    creditedAffiliateRow = await getAffiliateById(lock.affiliate_id as string)
    const imported = creditedAffiliateRow?.program_version === 'bixgrow_v1'
    const months = imported ? 0 : settings.windows.renewal_months
    if (imported && creditedAffiliateRow?.source_program === 'GOLD TIER' && new Date(o.orderCreatedAt || Date.now()).getTime() - lockedAt.getTime() > 365 * 86_400_000) return { credited: false, reason: 'past_renewal_window' }
    const windowEnd = new Date(lockedAt)
    windowEnd.setMonth(windowEnd.getMonth() + months)
    if (months > 0 && Date.now() > windowEnd.getTime()) {
      return { credited: false, reason: 'past_renewal_window' }
    }
    creditedAffiliateRow = await getAffiliateById(lock.affiliate_id as string)
    isRenewal = true
  } else {
    // No lock: attribute via code (beats link), else the cart tag.
    let intended = null as Record<string, unknown> | null
    for (const code of o.discountCodes) {
      const a = await getAffiliateByCode(code)
      if (a) { intended = a; break }
    }
    if (!intended && o.refCode) intended = await getAffiliateByCode(o.refCode)
    if (!intended) return { credited: false, reason: 'no_attribution' }

    // New-customer rule: a customer with prior MOTION orders earns the affiliate nothing.
    if (intended.program_version !== 'bixgrow_v1' && settings.customer_discount.new_customers_only && o.ordersCount > 1) {
      return { credited: false, reason: 'existing_customer' }
    }
    creditedAffiliateRow = intended
  }

  if (creditedAffiliateRow?.program_version === 'athlete_15_v1') return { credited: false, reason: 'contract_requires_current_attribution' }
  if (!creditedAffiliateRow) return { credited: false, reason: 'affiliate_not_found' }
  if ((creditedAffiliateRow.status as string) === 'removed') {
    return { credited: false, reason: 'affiliate_removed' }
  }
  // Public applications (Phase 6) reserve a code while still pending — only an approved partner earns.
  if ((creditedAffiliateRow.status as string) !== 'approved') {
    return { credited: false, reason: 'affiliate_not_approved' }
  }
  // Self-purchase: a partner buying through their own link/code earns nothing — no commission,
  // no tier credit, no override for their recruiter, and no customer lock.
  if (sameInbox(email, creditedAffiliateRow.email as string)) {
    await raiseFlag(o.shopifyOrderId, creditedAffiliateRow.id as string, 'self_purchase', 'No commission was paid on this order.')
    return { credited: false, reason: 'self_purchase' }
  }

  const imported = creditedAffiliateRow.program_version === 'bixgrow_v1'
  if (!imported && o.event === 'created') return { credited: false, reason: 'program_requires_paid_order' }
  if (imported && !lock && !byCode && !verifyReferralProof(o.refProof, String(creditedAffiliateRow.code), o.orderCreatedAt || new Date().toISOString())) return { credited: false, reason: 'expired_or_unverified_referral' }
  if (imported && o.googleAdsReferral) return { credited: false, reason: 'google_ads_referral_not_allowed' }
  const creditedId = creditedAffiliateRow.id as string
  const recruiterId = imported ? null : (creditedAffiliateRow.recruiter_id as string | null) ?? null
  let grandRecruiterId: string | null = null
  if (recruiterId) {
    const recruiter = await getAffiliateById(recruiterId)
    grandRecruiterId = (recruiter?.recruiter_id as string | null) ?? null
  }

  // 2. Money.
  const saleRate = resolveSaleRate(
    { tier: creditedAffiliateRow.tier as string, custom_rate: creditedAffiliateRow.custom_rate as number },
    settings,
  )
  const rows = buildCommissionRows({
    basis: o.productSubtotal,
    saleRatePct: saleRate,
    tier: creditedAffiliateRow.tier as string,
    creditedAffiliateId: creditedId,
    recruiterId,
    grandRecruiterId,
    overrides: settings.overrides,
  })
  if (imported) {
    const amount = bixgrowCommissionAmount(o.contractLines, o.productSubtotal, saleRate)
    const sale = rows.find(row => row.kind === 'sale')
    if (sale) sale.amount = amount
    else if (amount > 0) rows.push({ kind: 'sale', affiliateId: creditedId, ratePct: saleRate, amount, tier: creditedAffiliateRow.tier as string })
    if (amount === 0) return { credited: false, reason: 'no_commissionable_amount' }
  }

  // 3. Write (idempotent). approve_at = now + pending window (return period).
  const approveAt = new Date()
  approveAt.setDate(approveAt.getDate() + (imported ? 0 : settings.windows.pending_days))

  let inserted = 0
  for (const r of rows) {
    if (r.kind !== 'sale' && (await getAffiliateById(r.affiliateId))?.program_version === 'athlete_15_v1') continue
    const res = await sql`
      INSERT INTO affiliate_commissions
        (shopify_order_id, affiliate_id, customer_email, kind, basis_amount, rate, amount, tier, is_renewal, status, approve_at, created_at)
      VALUES
        (${o.shopifyOrderId}, ${r.affiliateId}, ${email}, ${r.kind}, ${o.productSubtotal}, ${r.ratePct},
         ${r.amount}, ${r.tier ?? null}, ${isRenewal}, ${imported ? 'approved' : 'pending'}, ${approveAt.toISOString()}, ${o.orderCreatedAt || new Date().toISOString()}::timestamptz)
      ON CONFLICT (shopify_order_id, affiliate_id, kind) DO NOTHING
      RETURNING id
    `
    inserted += (res as unknown[]).length
  }

  // 4. Lifetime lock on the first credited (non-renewal) order.
  if (!lock) {
    await sql`
      INSERT INTO affiliate_customer_locks (email, affiliate_id, first_order_id)
      VALUES (${email}, ${creditedId}, ${o.shopifyOrderId})
      ON CONFLICT (email) DO NOTHING
    `
  }

  if (inserted === 0) return { credited: false, reason: 'already_processed', creditedAffiliate: creditedId }

  // Fraud check: same last name as the partner is worth a look (family buying to hit a tier).
  // The commission is recorded as usual but will not clear while the flag is open.
  const last = (o.customerLastName || '').trim().toLowerCase()
  if (!imported && last.length > 1 && last === String(creditedAffiliateRow.last_name || '').trim().toLowerCase()) {
    await raiseFlag(o.shopifyOrderId, creditedId, 'same_last_name', `Buyer last name matches the partner (${creditedAffiliateRow.last_name}).`)
  }
  // First sale ever -> a one-time congratulations email.
  const saleRow = rows.find((r) => r.kind === 'sale')
  if (!imported && saleRow && !isRenewal) {
    await sendOnce(creditedId, 'first_sale', '', () => firstSaleEmail(creditedAffiliateRow!.email as string, (creditedAffiliateRow!.first_name as string) || '', saleRow.amount))
  }
  return { credited: true, creditedAffiliate: creditedId, isRenewal, rows }
}

// ── refund reversal ──
// Record each refund adjustment and decrement the commission in one SQL statement.
// A repeated delivery applies only to commission rows not already adjusted by that
// Shopify refund. Distinct partial refunds accumulate, never below zero.
export async function reverseOrder(input: {
  shopifyRefundId: string
  shopifyOrderId: string
  refundedProductAmount: number
  contractLines?: ContractLine[]
}): Promise<{ reversed: boolean; rowsAffected: number }> {
  if (!sql) throw new Error('Database unavailable')
  if (!input.shopifyRefundId || !input.shopifyOrderId || !Number.isFinite(input.refundedProductAmount) || input.refundedProductAmount < 0) {
    throw new Error('Valid refund ID, order ID, and product amount required')
  }
  if (input.refundedProductAmount === 0) return { reversed: false, rowsAffected: 0 }
  await ensureAffiliateSchema()
  const lineBases = input.contractLines?.map(line => {
    if (![line.quantity, line.price, line.discount].every(Number.isFinite) || line.quantity < 0 || line.price < 0 || line.discount < 0) throw new Error('Invalid refund line amounts')
    return round2(Math.max(0, line.quantity * line.price - line.discount))
  }) ?? []
  if (lineBases.length && Math.abs(round2(lineBases.reduce((sum, n) => sum + n, 0)) - input.refundedProductAmount) > 0.011) throw new Error('Refund line totals do not match')
  await sql`INSERT INTO affiliate_refund_events (shopify_refund_id, shopify_order_id, product_amount, lines)
    VALUES (${input.shopifyRefundId}, ${input.shopifyOrderId}, ${input.refundedProductAmount}, ${input.contractLines ? JSON.stringify(input.contractLines) : null}::jsonb) ON CONFLICT DO NOTHING`
  const contractRows = await reverseContractOrder(input)
  const rows = await sql`
    WITH locked AS MATERIALIZED (
      SELECT c.id, c.affiliate_id, c.payout_id, c.status, c.amount, c.rate, c.shopify_order_id,
        GREATEST(0, c.amount + CASE WHEN c.status = 'paid' THEN COALESCE((
          SELECT SUM(debit.amount) FROM affiliate_commissions debit WHERE debit.shopify_order_id = c.shopify_order_id AND debit.affiliate_id = c.affiliate_id AND debit.kind LIKE 'refund:%'
        ), 0) ELSE 0 END) AS remaining,
        CASE WHEN ${input.refundedProductAmount}::numeric + COALESCE((
          SELECT SUM(previous.refunded_product_amount) FROM affiliate_refund_adjustments previous
          WHERE previous.commission_id = c.id AND previous.shopify_refund_id <> ${input.shopifyRefundId}
        ), 0) >= c.basis_amount THEN c.amount
        WHEN a.program_version = 'bixgrow_v1' AND jsonb_array_length(${JSON.stringify(lineBases)}::jsonb) > 0 THEN
          LEAST(c.amount, (SELECT SUM(ROUND(value::numeric * c.rate / 100, 2)) FROM jsonb_array_elements_text(${JSON.stringify(lineBases)}::jsonb)))
        ELSE LEAST(c.amount, ROUND(LEAST(c.basis_amount, ${input.refundedProductAmount}::numeric) * c.rate / 100, 2)) END AS requested_reduction
      FROM affiliate_commissions c JOIN affiliates a ON a.id = c.affiliate_id
      WHERE c.shopify_order_id = ${input.shopifyOrderId} AND c.basis_amount > 0
        AND a.program_version IS DISTINCT FROM 'athlete_15_v1'
        AND (c.status IN ('pending', 'approved', 'queued') OR (c.status = 'paid' AND a.program_version = 'bixgrow_v1'))
      FOR UPDATE OF c
    ), reductions AS (
      SELECT locked.*, LEAST(remaining, requested_reduction) AS reduction FROM locked
    ), accepted AS (
      INSERT INTO affiliate_refund_adjustments (shopify_refund_id, commission_id, refunded_product_amount)
      SELECT ${input.shopifyRefundId}, id, ${input.refundedProductAmount} FROM reductions
      ON CONFLICT (shopify_refund_id, commission_id) DO NOTHING RETURNING commission_id
    ), changed AS (
      UPDATE affiliate_commissions c SET amount = c.amount - l.reduction,
        status = CASE WHEN c.amount - l.reduction <= 0 THEN 'reversed' ELSE c.status END,
        reversed_at = CASE WHEN c.amount - l.reduction <= 0 THEN now() ELSE c.reversed_at END
      FROM reductions l JOIN accepted a ON a.commission_id = l.id
      WHERE c.id = l.id AND c.status IN ('pending', 'approved', 'queued')
      RETURNING c.id, l.payout_id, l.reduction
    ), batches AS (
      UPDATE affiliate_payouts p SET amount = GREATEST(0, p.amount - c.reduction)
      FROM (SELECT payout_id, SUM(reduction) AS reduction FROM changed GROUP BY payout_id) c
      WHERE p.id = c.payout_id AND p.status = 'pending' RETURNING p.id
    ), debits AS (
      INSERT INTO affiliate_commissions (shopify_order_id, affiliate_id, kind, basis_amount, rate, amount, tier, status, approve_at)
      SELECT l.shopify_order_id, l.affiliate_id, 'refund:' || ${input.shopifyRefundId}, -${input.refundedProductAmount}::numeric, l.rate, -l.reduction, 'bixgrow', 'approved', now()
      FROM reductions l JOIN accepted a ON a.commission_id = l.id WHERE l.status = 'paid' AND l.reduction > 0
      ON CONFLICT (shopify_order_id, affiliate_id, kind) DO NOTHING RETURNING id
    ) SELECT id FROM changed UNION ALL SELECT id FROM debits
  `
  return { reversed: rows.length + contractRows > 0, rowsAffected: rows.length + contractRows }
}

export async function cancelAffiliateOrder(shopifyOrderId: string) {
  if (!sql) throw new Error('Database unavailable')
  await ensureAffiliateSchema()
  await sql`INSERT INTO affiliate_order_cancellations (shopify_order_id) VALUES (${shopifyOrderId}) ON CONFLICT DO NOTHING`
  const [row] = await sql`SELECT MAX(basis_amount) AS basis FROM affiliate_commissions WHERE shopify_order_id = ${shopifyOrderId} AND basis_amount > 0`
  if (!row?.basis) return { reversed: false, rowsAffected: 0 }
  return reverseOrder({ shopifyOrderId, shopifyRefundId: 'cancel:' + shopifyOrderId, refundedProductAmount: Number(row.basis) })
}
