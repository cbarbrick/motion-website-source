import { buildContractPayouts } from './contract-commissions'
// ── MOTION Affiliate monthly automation (Phase 5) ──
// Three jobs, driven by the editable affiliate_settings:
//   1. approvePendingCommissions — pending -> approved once the return window (approve_at) passes.
//      Overrides also enforce "active-to-earn": the recruiter must have made >=1 of their OWN
//      sales in the same month, else the override is voided.
//   2. recalcTiers — monthly tier placement from last month's referred sales; rises freely but
//      drops at most one tier per month (everyone floors at the first tier).
//   3. buildPayouts — batch approved, unpaid commissions per affiliate; pay when >= the $ minimum,
//      otherwise the balance rolls over to next month.
//
// Idempotent by construction: approving/paying flips a status so a re-run finds nothing to do.
// All DB-backed; no giveaway tables touched.

import { sql, ensureAffiliateSchema } from './affiliate-db'
import { FALLBACK_SETTINGS, type ProgramSettings, round2 } from './affiliate-commissions'
import { getAffiliateSettings } from './affiliate-db'
import { scanFraud } from './affiliate-fraud'
import { sendOnce } from './affiliate-notify'
import { tierUpEmail, monthlyStatementEmail, nudgeEmail } from './affiliate-email'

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

// ── 1. Approve cleared commissions ──
export async function approvePendingCommissions(now = new Date()): Promise<{
  approvedSales: number
  approvedOverrides: number
  voidedOverrides: number
}> {
  if (!sql) return { approvedSales: 0, approvedOverrides: 0, voidedOverrides: 0 }
  await ensureAffiliateSchema()
  const nowIso = now.toISOString()

  // Direct sales: approve any pending row past its window with a positive amount.
  const sales = (await sql`
    UPDATE affiliate_commissions
    SET status = 'approved'
    WHERE kind = 'sale' AND status = 'pending' AND reversed_at IS NULL
      AND amount > 0 AND approve_at IS NOT NULL AND approve_at <= ${nowIso}
      AND NOT EXISTS (SELECT 1 FROM affiliate_fraud_flags f WHERE f.shopify_order_id = affiliate_commissions.shopify_order_id AND f.status = 'open')
    RETURNING id
  `) as unknown[]

  // Overrides: approve only if the recruiter made >=1 of their own (non-reversed) sales in the
  // SAME calendar month as the override; otherwise void it (active-to-earn rule).
  const dueOverrides = (await sql`
    SELECT id, affiliate_id, created_at FROM affiliate_commissions
    WHERE kind IN ('override_l1', 'override_l2') AND status = 'pending' AND reversed_at IS NULL
      AND amount > 0 AND approve_at IS NOT NULL AND approve_at <= ${nowIso}
      AND NOT EXISTS (SELECT 1 FROM affiliate_fraud_flags f WHERE f.shopify_order_id = affiliate_commissions.shopify_order_id AND f.status = 'open')
  `) as Record<string, unknown>[]

  let approvedOverrides = 0
  let voidedOverrides = 0
  for (const ov of dueOverrides) {
    const active = (await sql`
      SELECT 1 FROM affiliate_commissions
      WHERE affiliate_id = ${ov.affiliate_id as string} AND kind = 'sale' AND status <> 'reversed'
        AND date_trunc('month', created_at) = date_trunc('month', ${ov.created_at as string}::timestamptz)
      LIMIT 1
    `) as unknown[]
    if (active.length) {
      await sql`UPDATE affiliate_commissions SET status = 'approved' WHERE id = ${ov.id as number}`
      approvedOverrides++
    } else {
      await sql`UPDATE affiliate_commissions SET status = 'void_inactive' WHERE id = ${ov.id as number}`
      voidedOverrides++
    }
  }
  return { approvedSales: sales.length, approvedOverrides, voidedOverrides }
}

// ── 2. Monthly tier recalculation ──
export async function recalcTiers(now = new Date()): Promise<{ changed: { id: string; from: string; to: string }[] }> {
  if (!sql) return { changed: [] }
  await ensureAffiliateSchema()
  const settings = await loadSettings()
  const tiers = [...settings.tiers].sort((a, b) => a.min - b.min)

  // Last calendar month window.
  const start = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  const end = new Date(now.getFullYear(), now.getMonth(), 1)

  const affiliates = (await sql`SELECT id, tier, email, first_name FROM affiliates WHERE status IN ('approved', 'pending') AND program_version IS DISTINCT FROM 'athlete_15_v1' AND program_version IS DISTINCT FROM 'bixgrow_v1'`) as Record<string, unknown>[]
  const changed: { id: string; from: string; to: string }[] = []

  for (const a of affiliates) {
    const rows = (await sql`
      SELECT COALESCE(SUM(basis_amount), 0)::float8 AS sales FROM affiliate_commissions
      WHERE affiliate_id = ${a.id as string} AND kind = 'sale' AND status <> 'reversed'
        AND created_at >= ${start.toISOString()} AND created_at < ${end.toISOString()}
    `) as Record<string, unknown>[]
    const lastMonthSales = Number(rows[0]?.sales ?? 0)

    let qualifiedIdx = 0
    for (let i = 0; i < tiers.length; i++) if (lastMonthSales >= tiers[i].min) qualifiedIdx = i
    const currentIdx = Math.max(0, tiers.findIndex((t) => t.key === a.tier))
    // Rise freely; drop at most one tier per month.
    const nextIdx = qualifiedIdx >= currentIdx ? qualifiedIdx : Math.max(qualifiedIdx, currentIdx - 1)
    const nextKey = tiers[nextIdx].key
    if (nextKey !== a.tier) {
      await sql`UPDATE affiliates SET tier = ${nextKey} WHERE id = ${a.id as string}`
      changed.push({ id: a.id as string, from: a.tier as string, to: nextKey })
      if (nextIdx > currentIdx) {
        const period = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}`
        await sendOnce(a.id as string, 'tier_up', period, () => tierUpEmail(a.email as string, (a.first_name as string) || '', tiers[nextIdx].label, tiers[nextIdx].rate))
      }
    }
  }
  return { changed }
}

export function payoutHoldReason(a: Record<string, unknown> | undefined): string | null {
  if (!a?.w9_on_file) return 'W-9 not on file'
  if (!a.payout_method || !a.payout_email) return 'Payout details missing'
  return null
}

// ── 3. Build payout batch ──
export async function buildPayouts(now = new Date()): Promise<{
  period: string
  payouts: { affiliateId: string; amount: number }[]
  rolledOver: { affiliateId: string; amount: number }[]
  held: { affiliateId: string; amount: number; reason: string }[]
}> {
  if (!sql) return { period: '', payouts: [], rolledOver: [], held: [] }
  await ensureAffiliateSchema()
  const settings = await loadSettings()
  const min = settings.payout.min
  const period = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`

  // Sum approved, unpaid commissions per affiliate.
  const balances = (await sql`
    SELECT affiliate_id, SUM(amount)::float8 AS due FROM affiliate_commissions
    WHERE status = 'approved' AND reversed_at IS NULL AND affiliate_id IN (SELECT id FROM affiliates WHERE program_version IS DISTINCT FROM 'athlete_15_v1' AND program_version IS DISTINCT FROM 'bixgrow_v1')
    GROUP BY affiliate_id
  `) as Record<string, unknown>[]

  const payouts: { affiliateId: string; amount: number }[] = []
  const rolledOver: { affiliateId: string; amount: number }[] = []
  const held: { affiliateId: string; amount: number; reason: string }[] = []

  for (const b of balances) {
    const affiliateId = b.affiliate_id as string
    const due = round2(Number(b.due))
    if (due < min) { rolledOver.push({ affiliateId, amount: due }); continue }

    // Skip if a payout for this (affiliate, period) already exists (re-run safety).
    const existing = (await sql`SELECT 1 FROM affiliate_payouts WHERE affiliate_id = ${affiliateId} AND period = ${period} LIMIT 1`) as unknown[]
    if (existing.length) continue

    const method = (await sql`SELECT payout_method, payout_email, w9_on_file FROM affiliates WHERE id = ${affiliateId}`) as Record<string, unknown>[]
    // Nothing is paid without a W-9 on file and somewhere to send the money. The balance stays
    // approved and is picked up by the first batch after the details arrive.
    const why = payoutHoldReason(method[0])
    if (why) { held.push({ affiliateId, amount: due, reason: why }); continue }
    await sql`WITH eligible AS MATERIALIZED (
      SELECT id, amount FROM affiliate_commissions WHERE affiliate_id = ${affiliateId}
        AND status = 'approved' AND reversed_at IS NULL AND payout_id IS NULL FOR UPDATE SKIP LOCKED
    ), batch AS (
      INSERT INTO affiliate_payouts (affiliate_id, period, amount, status, method)
      SELECT ${affiliateId}, ${period}, SUM(amount), 'pending', ${(method[0]?.payout_method as string) ?? null}
      FROM eligible HAVING SUM(amount) >= ${min} RETURNING id
    ) UPDATE affiliate_commissions SET status = 'queued', payout_id = batch.id
      FROM eligible CROSS JOIN batch WHERE affiliate_commissions.id = eligible.id`
    payouts.push({ affiliateId, amount: due })
  }
  return { period, payouts, rolledOver, held }
}

// ── 4. Monthly statement emails (last calendar month, partners with any activity) ──
export async function sendMonthlyStatements(now = new Date()): Promise<{ sent: number }> {
  if (!sql) return { sent: 0 }
  await ensureAffiliateSchema()
  const settings = await loadSettings()
  const start = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  const end = new Date(now.getFullYear(), now.getMonth(), 1)
  const period = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}`
  const label = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(start)
  const rows = (await sql`
    SELECT a.id, a.email, a.first_name, a.tier, a.program_version,
      COALESCE(SUM(c.basis_amount) FILTER (WHERE c.kind = 'sale'), 0)::float8 AS sales,
      COUNT(*) FILTER (WHERE c.kind = 'sale')::int AS orders,
      COALESCE(SUM(c.amount), 0)::float8 AS earned
    FROM affiliates a JOIN affiliate_commissions c ON c.affiliate_id = a.id
    WHERE a.status = 'approved' AND a.program_version IS DISTINCT FROM 'bixgrow_v1' AND c.reversed_at IS NULL AND c.status NOT IN ('reversed', 'void_inactive')
      AND c.created_at >= ${start.toISOString()} AND c.created_at < ${end.toISOString()}
    GROUP BY a.id
  `) as Record<string, unknown>[]
  let sent = 0
  for (const r of rows) {
    const cleared = (await sql`SELECT COALESCE(SUM(amount), 0)::float8 AS v FROM affiliate_commissions WHERE affiliate_id = ${r.id as string} AND status = 'approved' AND reversed_at IS NULL`) as { v: number }[]
    const tier = settings.tiers.find((t) => t.key === r.tier) ?? settings.tiers[0]
    const ok = await sendOnce(r.id as string, 'statement', period, () => monthlyStatementEmail({
      to: r.email as string, firstName: (r.first_name as string) || '', monthLabel: label,
      sales: round2(Number(r.sales)), orders: Number(r.orders), earned: round2(Number(r.earned)), cleared: round2(Number(cleared[0]?.v ?? 0)), tierLabel: r.program_version === 'athlete_15_v1' ? 'Contract: flat 15%' : tier.label,
    }))
    if (ok) sent++
  }
  return { sent }
}

// ── 5. Inactivity nudge: approved 30+ days ago, no click and no sale in 30 days. Once a month at most. ──
export async function sendInactivityNudges(now = new Date()): Promise<{ sent: number }> {
  if (!sql) return { sent: 0 }
  await ensureAffiliateSchema()
  const cutoff = new Date(now.getTime() - 30 * 86_400_000).toISOString()
  const period = now.toISOString().slice(0, 7)
  const rows = (await sql`
    SELECT a.id, a.email, a.first_name, a.code FROM affiliates a
    WHERE a.program_version IS DISTINCT FROM 'athlete_15_v1' AND program_version IS DISTINCT FROM 'bixgrow_v1' AND a.status = 'approved' AND a.approved_at IS NOT NULL AND a.approved_at < ${cutoff}
      AND NOT EXISTS (SELECT 1 FROM affiliate_clicks k WHERE k.affiliate_id = a.id AND k.created_at > ${cutoff})
      AND NOT EXISTS (SELECT 1 FROM affiliate_commissions c WHERE c.affiliate_id = a.id AND c.kind = 'sale' AND c.created_at > ${cutoff})
  `) as Record<string, unknown>[]
  let sent = 0
  for (const r of rows) {
    if (await sendOnce(r.id as string, 'nudge', period, () => nudgeEmail(r.email as string, (r.first_name as string) || '', r.code as string))) sent++
  }
  return { sent }
}

// ── Orchestrator: run daily; fire the monthly jobs only on payout day ──
export async function runAffiliateJobs(now = new Date()): Promise<Record<string, unknown>> {
  const settings = await loadSettings()
  const fraud = await scanFraud(now) // first, so today's flags hold today's approvals
  const contractPayouts = await buildContractPayouts(now)
  const approve = await approvePendingCommissions(now)
  const nudges = await sendInactivityNudges(now)
  const isPayoutDay = now.getDate() === settings.payout.day
  if (!isPayoutDay) return { ranMonthly: false, fraud, approve, nudges, contractPayouts }
  const tiers = await recalcTiers(now)
  const payouts = await buildPayouts(now)
  const statements = await sendMonthlyStatements(now)
  return { ranMonthly: true, fraud, approve, nudges, tiers, payouts, statements, contractPayouts }
}

// Existing BixGrow accounts retain their $25 minimum and manual batch preparation.
// This is called only by an authenticated owner's explicit action, never by the daily cron.
export async function buildBixgrowPayouts(now = new Date()) {
  if (!sql) return []
  await ensureAffiliateSchema()
  return sql`WITH eligible AS MATERIALIZED (
    SELECT c.id, c.affiliate_id, c.amount, a.payout_method
    FROM affiliate_commissions c JOIN affiliates a ON a.id = c.affiliate_id
    WHERE a.program_version = 'bixgrow_v1' AND a.status = 'approved'
      AND a.w9_on_file AND a.payout_method IN ('paypal', 'bank', 'venmo', 'cashapp')
      AND NULLIF(TRIM(a.payout_email), '') IS NOT NULL
      AND c.status = 'approved' AND c.payout_id IS NULL AND c.reversed_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM affiliate_fraud_flags f WHERE f.shopify_order_id = c.shopify_order_id AND f.status IN ('open', 'confirmed'))
    FOR UPDATE OF c SKIP LOCKED
  ), batches AS (
    INSERT INTO affiliate_payouts (affiliate_id, period, amount, status, method)
    SELECT affiliate_id, ${now.toISOString().slice(0, 7)}, SUM(amount), 'pending', MAX(payout_method)
    FROM eligible GROUP BY affiliate_id HAVING SUM(amount) >= 25 RETURNING id, affiliate_id, amount
  ), allocated AS (
    UPDATE affiliate_commissions c SET status = 'queued', payout_id = b.id
    FROM eligible e JOIN batches b ON b.affiliate_id = e.affiliate_id WHERE c.id = e.id RETURNING c.id
  ) SELECT * FROM batches`
}
