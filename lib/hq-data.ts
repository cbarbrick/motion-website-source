// ── MOTION Partner HQ data (Phase 8) ──
// Queries and mutations behind the admin panel. Every read takes a `scope`: null for full admins,
// or the list of affiliate ids a manager is allowed to see (their network). Mutations that
// managers must never reach (rates, payouts, ledger edits, settings) are gated in the actions
// layer by role — this module only enforces data shape.

import { sql, ensureAffiliateSchema, getAffiliateSettings, setAffiliateSetting, DEFAULT_SETTINGS } from './affiliate-db'
import { FALLBACK_SETTINGS, round2, type ProgramSettings, type Tier } from './affiliate-commissions'
import { payoutHoldReason } from './affiliate-jobs'
import { adminGraphQL, shopifyAdminReady } from './shopify-admin'
import type { PartnerPrice } from './affiliate-portal'

type Scope = string[] | null
type Row = Record<string, unknown>
const n = (v: unknown) => Number(v ?? 0) || 0
const ids = (s: Scope) => s ?? []

// ── overview ──
export interface HqOverview {
  revenueMonth: number // referred product sales this month
  commissionMonth: number // commission + overrides generated this month
  commissionPct: number // commissionMonth as % of revenueMonth
  owedPending: number
  owedCleared: number // approved, waiting for the next payout
  partners: number
  applications: number
  openFlags: number
  top: { id: string; name: string; code: string; sales: number; earned: number }[]
}

export async function getOverview(scope: Scope): Promise<HqOverview> {
  if (!sql) throw new Error('DB not configured')
  await ensureAffiliateSchema()
  const all = scope === null
  const m = (await sql`
    SELECT
      COALESCE(SUM(basis_amount) FILTER (WHERE kind = 'sale' AND created_at >= date_trunc('month', now())), 0) AS revenue,
      COALESCE(SUM(amount) FILTER (WHERE created_at >= date_trunc('month', now())), 0) AS commission,
      COALESCE(SUM(amount) FILTER (WHERE status = 'pending'), 0) AS pending,
      COALESCE(SUM(amount) FILTER (WHERE status = 'approved'), 0) AS cleared
    FROM affiliate_commissions
    WHERE reversed_at IS NULL AND status NOT IN ('reversed', 'void_inactive') AND (${all} OR affiliate_id = ANY(${ids(scope)}::text[]))
  `) as Row[]
  const c = (await sql`
    SELECT
      COUNT(*) FILTER (WHERE status = 'approved') AS partners,
      COUNT(*) FILTER (WHERE status = 'pending') AS applications
    FROM affiliates a
    WHERE (${all} OR a.id = ANY(${ids(scope)}::text[]) OR a.recruiter_id = ANY(${ids(scope)}::text[]))
  `) as Row[]
  const f = (await sql`SELECT COUNT(*) AS c FROM affiliate_fraud_flags WHERE status = 'open' AND (${all} OR affiliate_id = ANY(${ids(scope)}::text[]))`) as Row[]
  const top = (await sql`
    SELECT a.id, a.first_name, a.last_name, a.code,
      COALESCE(SUM(c.basis_amount) FILTER (WHERE c.kind = 'sale'), 0) AS sales, COALESCE(SUM(c.amount), 0) AS earned
    FROM affiliates a JOIN affiliate_commissions c ON c.affiliate_id = a.id
    WHERE c.created_at >= date_trunc('month', now()) AND c.reversed_at IS NULL AND c.status NOT IN ('reversed', 'void_inactive')
      AND (${all} OR a.id = ANY(${ids(scope)}::text[]))
    GROUP BY a.id ORDER BY sales DESC LIMIT 5
  `) as Row[]
  const revenue = round2(n(m[0].revenue))
  const commission = round2(n(m[0].commission))
  return {
    revenueMonth: revenue,
    commissionMonth: commission,
    commissionPct: revenue > 0 ? Math.round((commission / revenue) * 1000) / 10 : 0,
    owedPending: round2(n(m[0].pending)),
    owedCleared: round2(n(m[0].cleared)),
    partners: n(c[0].partners),
    applications: n(c[0].applications),
    openFlags: n(f[0].c),
    top: top.map((t) => ({ id: t.id as string, name: `${t.first_name ?? ''} ${t.last_name ?? ''}`.trim() || (t.code as string), code: t.code as string, sales: round2(n(t.sales)), earned: round2(n(t.earned)) })),
  }
}

// ── applications ──
// A manager sees applicants who came through their network's recruit links.
export async function listApplicationsScoped(scope: Scope): Promise<Row[]> {
  if (!sql) return []
  await ensureAffiliateSchema()
  return (await sql`
    SELECT a.id, a.code, a.email, a.first_name, a.last_name, a.phone, a.instagram, a.tiktok, a.audience, a.about, a.created_at, a.program_version,
           r.code AS recruiter_code, r.first_name AS recruiter_name
    FROM affiliates a LEFT JOIN affiliates r ON r.id = a.recruiter_id
    WHERE a.status = 'pending' AND (${scope === null} OR a.recruiter_id = ANY(${ids(scope)}::text[]))
    ORDER BY a.created_at
  `) as Row[]
}

// May this scope act on this (pending) applicant?
export async function canManageApplicant(scope: Scope, affiliateId: string): Promise<boolean> {
  if (scope === null) return true
  if (!sql) return false
  const rows = (await sql`SELECT recruiter_id FROM affiliates WHERE id = ${affiliateId}`) as { recruiter_id: string | null }[]
  return !!rows[0]?.recruiter_id && scope.includes(rows[0].recruiter_id)
}

// ── partners ──
export async function listPartners(scope: Scope, opts: { q?: string; status?: string; limit?: number | null; offset?: number } = {}): Promise<Row[]> {
  if (!sql) return []
  await ensureAffiliateSchema()
  const q = `%${(opts.q ?? '').trim().toLowerCase()}%`
  const status = opts.status ?? ''
  return (await sql`
    SELECT COUNT(*) OVER()::int AS total_count, a.id, a.code, a.email, a.first_name, a.last_name, a.tier, a.custom_rate, a.status, a.w9_on_file, a.created_at, a.approved_at, a.program_version, a.source_program,
           r.code AS recruiter_code,
           (SELECT COALESCE(SUM(c.basis_amount), 0) FROM affiliate_commissions c WHERE c.affiliate_id = a.id AND c.kind = 'sale'
              AND c.reversed_at IS NULL AND c.created_at >= date_trunc('month', now())) AS month_sales,
           (SELECT COALESCE(SUM(c.amount), 0) FROM affiliate_commissions c WHERE c.affiliate_id = a.id AND c.status IN ('pending', 'approved', 'queued') AND c.reversed_at IS NULL) AS owed,
           (SELECT COUNT(*) FROM affiliates x WHERE x.recruiter_id = a.id AND x.status = 'approved') AS recruits
    FROM affiliates a LEFT JOIN affiliates r ON r.id = a.recruiter_id
    WHERE a.status <> 'pending'
      AND (${status === ''} OR a.status = ${status})
      AND (${scope === null} OR a.id = ANY(${ids(scope)}::text[]))
      AND (lower(a.code) LIKE ${q} OR lower(a.email) LIKE ${q} OR lower(COALESCE(a.first_name, '') || ' ' || COALESCE(a.last_name, '')) LIKE ${q})
    ORDER BY month_sales DESC, a.created_at DESC, a.id LIMIT ${opts.limit === null ? null : Math.min(500, Math.max(1, opts.limit ?? 50))} OFFSET ${Math.max(0, opts.offset ?? 0)}
  `) as Row[]
}

export async function getPartner(id: string): Promise<Row | null> {
  if (!sql) return null
  await ensureAffiliateSchema()
  const rows = (await sql`
    SELECT a.*, r.code AS recruiter_code, r.first_name AS recruiter_name
    FROM affiliates a LEFT JOIN affiliates r ON r.id = a.recruiter_id WHERE a.id = ${id}
  `) as Row[]
  return rows[0] ?? null
}

export const PARTNER_STATUSES = ['approved', 'paused', 'removed', 'denied'] as const

// Admin edit of a partner. Changing the recruiter must not create a loop (A under B under A).
export async function updatePartner(
  id: string,
  p: { tier?: string; customRate?: string; status?: string; recruiterCode?: string; w9?: boolean; notes?: string },
  validTiers: string[],
): Promise<void> {
  if (!sql) throw new Error('DB not configured')
  const cur = await getPartner(id)
  if (!cur) throw new Error('Partner not found.')

  if (cur.program_version === 'athlete_15_v1' && ((p.status !== undefined && p.status !== cur.status) || (p.customRate !== undefined && Number(p.customRate) !== 15))) throw new Error('Use the signed contract workflow for this partner. Rate changes require a signed amendment.')

  const tier = cur.program_version !== 'bixgrow_v1' && p.tier && validTiers.includes(p.tier) ? p.tier : (cur.tier as string)
  let rate: number | null = cur.program_version === 'athlete_15_v1' ? 15 : cur.program_version === 'bixgrow_v1' ? Number(cur.custom_rate) : null
  if (p.customRate !== undefined && p.customRate.trim() !== '') {
    rate = Number(p.customRate)
    if (![10, 15].includes(rate)) throw new Error('Commission must be 10% or 15%.')
  }
  let status = cur.status as string
  if (p.status && (PARTNER_STATUSES as readonly string[]).includes(p.status)) {
    if (cur.status === 'pending') throw new Error('Approve or reject this application first.')
    status = p.status
  }

  let recruiterId = (cur.recruiter_id as string | null) ?? null
  if (cur.program_version === 'bixgrow_v1' && p.recruiterCode?.trim()) throw new Error('Recruiting commissions are not part of this imported program.')
  if (p.recruiterCode !== undefined) {
    const code = p.recruiterCode.trim().toUpperCase()
    if (!code) recruiterId = null
    else {
      const r = (await sql`SELECT id FROM affiliates WHERE code = ${code}`) as { id: string }[]
      if (!r[0]) throw new Error(`No partner has the code ${code}.`)
      if (r[0].id === id) throw new Error('A partner cannot be their own recruiter.')
      const loop = (await sql`
        WITH RECURSIVE up AS (
          SELECT id, recruiter_id FROM affiliates WHERE id = ${r[0].id}
          UNION
          SELECT a.id, a.recruiter_id FROM affiliates a JOIN up ON a.id = up.recruiter_id
        ) SELECT 1 FROM up WHERE id = ${id} LIMIT 1
      `) as unknown[]
      if (loop.length) throw new Error('That would make a loop: the new recruiter is already beneath this partner.')
      recruiterId = r[0].id
    }
  }

  await sql`
    UPDATE affiliates SET tier = ${tier}, custom_rate = ${rate}, status = ${status}, recruiter_id = ${recruiterId},
      w9_on_file = ${p.w9 ?? (cur.w9_on_file as boolean)}, notes = ${p.notes !== undefined ? p.notes.trim().slice(0, 2000) : (cur.notes as string | null)}
    WHERE id = ${id}
  `
  // A paused or removed partner is signed out of the portal app.
  if (status === 'removed') await sql`DELETE FROM affiliate_sessions WHERE affiliate_id = ${id}`
}

// ── network ──
export interface NetNode { id: string; name: string; code: string; status: string; tier: string; monthSales: number; recruiterId: string | null; children: NetNode[] }

export async function getNetwork(scope: Scope): Promise<NetNode[]> {
  if (!sql) return []
  await ensureAffiliateSchema()
  const rows = (await sql`
    SELECT a.id, a.first_name, a.last_name, a.code, a.status, a.tier, a.recruiter_id,
      (SELECT COALESCE(SUM(c.basis_amount), 0) FROM affiliate_commissions c WHERE c.affiliate_id = a.id AND c.kind = 'sale'
         AND c.reversed_at IS NULL AND c.created_at >= date_trunc('month', now())) AS month_sales
    FROM affiliates a
    WHERE a.status IN ('approved', 'paused') AND (${scope === null} OR a.id = ANY(${ids(scope)}::text[]))
    ORDER BY a.created_at
  `) as Row[]
  const map = new Map<string, NetNode>()
  for (const r of rows) {
    map.set(r.id as string, {
      id: r.id as string, name: `${r.first_name ?? ''} ${r.last_name ?? ''}`.trim() || (r.code as string), code: r.code as string,
      status: r.status as string, tier: r.tier as string, monthSales: round2(n(r.month_sales)), recruiterId: (r.recruiter_id as string | null) ?? null, children: [],
    })
  }
  const roots: NetNode[] = []
  for (const node of map.values()) {
    const parent = node.recruiterId ? map.get(node.recruiterId) : undefined
    if (parent) parent.children.push(node)
    else roots.push(node)
  }
  return roots
}

export const networkSales = (node: NetNode): number => round2(node.monthSales + node.children.reduce((a, c) => a + networkSales(c), 0))

// ── payouts ──
export async function listPayouts(status?: string): Promise<Row[]> {
  if (!sql) return []
  await ensureAffiliateSchema()
  return (await sql`
    SELECT p.id, p.period, p.amount, p.status, p.method, p.paid_at, p.paid_by, p.note, p.created_at,
           a.id AS affiliate_id, a.code, a.first_name, a.last_name, a.email, a.payout_method, a.payout_email
    FROM affiliate_payouts p JOIN affiliates a ON a.id = p.affiliate_id
    WHERE (${!status} OR p.status = ${status ?? ''})
    ORDER BY p.created_at DESC, p.id DESC LIMIT 500
  `) as Row[]
}

// Cleared balances that have not been batched yet, and whether each is ready to pay.
export async function listBalances(min: number): Promise<{ id: string; name: string; code: string; due: number; hold: string | null }[]> {
  if (!sql) return []
  await ensureAffiliateSchema()
  const rows = (await sql`
    SELECT a.id, a.first_name, a.last_name, a.code, a.program_version, a.w9_on_file, a.payout_method, a.payout_email, SUM(c.amount) AS due
    FROM affiliate_commissions c JOIN affiliates a ON a.id = c.affiliate_id
    WHERE c.status = 'approved' AND c.reversed_at IS NULL GROUP BY a.id ORDER BY due DESC
  `) as Row[]
  return rows.map((r) => {
    const due = round2(n(r.due))
    return {
      id: r.id as string, name: `${r.first_name ?? ''} ${r.last_name ?? ''}`.trim() || (r.code as string), code: r.code as string, due,
      hold: payoutHoldReason(r) ?? (r.program_version !== 'athlete_15_v1' && due < (r.program_version === 'bixgrow_v1' ? 25 : min) ? `Under the $${r.program_version === 'bixgrow_v1' ? 25 : min} minimum, rolls over` : null),
    }
  })
}

export async function markPayoutPaid(id: number, by: string, note: string): Promise<void> {
  if (!sql) throw new Error('DB not configured')
  const rows = (await sql`
    WITH locked AS MATERIALIZED (SELECT id FROM affiliate_commissions WHERE payout_id = ${id} FOR UPDATE),
    paid AS (UPDATE affiliate_payouts SET status = 'paid', paid_at = now(), paid_by = ${by}, note = ${note.trim().slice(0, 300) || null}
    WHERE id = ${id} AND status = 'pending' AND amount > 0 AND (SELECT COUNT(*) FROM locked) >= 0
      AND NOT EXISTS (SELECT 1 FROM affiliate_commissions c JOIN affiliate_fraud_flags f ON f.shopify_order_id = c.shopify_order_id WHERE c.payout_id = ${id} AND c.status <> 'reversed' AND f.status IN ('open', 'confirmed')) RETURNING id), commissions AS (
      UPDATE affiliate_commissions SET status = 'paid' WHERE payout_id IN (SELECT id FROM paid) AND status = 'queued' RETURNING id
    ) SELECT id FROM paid
  `) as unknown[]
  if (!rows.length) throw new Error('That payout was already marked paid.')
}

// ── ledger ──
export async function listCommissions(scope: Scope, opts: { status?: string; affiliateId?: string; limit?: number } = {}): Promise<Row[]> {
  if (!sql) return []
  await ensureAffiliateSchema()
  const status = opts.status ?? ''
  const aff = opts.affiliateId ?? ''
  return (await sql`
    SELECT c.id, c.shopify_order_id, c.kind, c.basis_amount, c.rate, c.amount, c.status, c.is_renewal, c.created_at, c.approve_at, c.adjust_note,
           a.id AS affiliate_id, a.code, a.first_name
    FROM affiliate_commissions c JOIN affiliates a ON a.id = c.affiliate_id
    WHERE (${status === ''} OR c.status = ${status}) AND (${aff === ''} OR c.affiliate_id = ${aff})
      AND (${scope === null} OR c.affiliate_id = ANY(${ids(scope)}::text[]))
    ORDER BY c.created_at DESC, c.id DESC LIMIT ${opts.limit ?? 200}
  `) as Row[]
}

// Manual correction. Only rows that have not been paid out can be changed; a reason is required.
export async function adjustCommission(id: number, action: 'reverse' | 'set', amount: number | null, reason: string): Promise<void> {
  if (!sql) throw new Error('DB not configured')
  if (reason.trim().length < 3) throw new Error('Add a short reason.')
  const note = reason.trim().slice(0, 300)
  const rows = action === 'reverse'
    ? ((await sql`UPDATE affiliate_commissions SET status = 'reversed', reversed_at = now(), adjust_note = ${note} WHERE id = ${id} AND status IN ('pending', 'approved') RETURNING id`) as unknown[])
    : ((await sql`UPDATE affiliate_commissions SET amount = ${round2(Math.max(0, amount ?? 0))}, adjust_note = ${note} WHERE id = ${id} AND status IN ('pending', 'approved') RETURNING id`) as unknown[])
  if (!rows.length) throw new Error('Only pending or cleared commissions can be changed. Paid ones must be corrected on the next payout.')
}

// ── reports ──
export interface ReportRow { id: string; name: string; code: string; tier: string; sales: number; newSales: number; renewalSales: number; orders: number; commission: number; overrides: number; clicks: number; conversion: number }

export function reportRange(key: string, now = new Date()): { start: Date; end: Date; label: string } {
  const y = now.getUTCFullYear(), m = now.getUTCMonth()
  if (key === 'last') return { start: new Date(Date.UTC(y, m - 1, 1)), end: new Date(Date.UTC(y, m, 1)), label: 'Last month' }
  if (key === '90') return { start: new Date(now.getTime() - 90 * 86_400_000), end: now, label: 'Last 90 days' }
  if (key === 'all') return { start: new Date(Date.UTC(2020, 0, 1)), end: now, label: 'All time' }
  return { start: new Date(Date.UTC(y, m, 1)), end: now, label: 'This month' }
}

export async function getReport(scope: Scope, start: Date, end: Date): Promise<ReportRow[]> {
  if (!sql) return []
  await ensureAffiliateSchema()
  const s = start.toISOString(), e = end.toISOString()
  const rows = (await sql`
    SELECT a.id, a.first_name, a.last_name, a.code, a.tier,
      COALESCE(SUM(c.basis_amount) FILTER (WHERE c.kind = 'sale'), 0) AS sales,
      COALESCE(SUM(c.basis_amount) FILTER (WHERE c.kind = 'sale' AND NOT c.is_renewal), 0) AS new_sales,
      COALESCE(SUM(c.basis_amount) FILTER (WHERE c.kind = 'sale' AND c.is_renewal), 0) AS renewal_sales,
      COUNT(c.id) FILTER (WHERE c.kind = 'sale') AS orders,
      COALESCE(SUM(c.amount) FILTER (WHERE c.kind = 'sale'), 0) AS commission,
      COALESCE(SUM(c.amount) FILTER (WHERE c.kind <> 'sale'), 0) AS overrides,
      (SELECT COUNT(*) FROM affiliate_clicks k WHERE k.affiliate_id = a.id AND k.created_at >= ${s} AND k.created_at < ${e}) AS clicks
    FROM affiliates a
    LEFT JOIN affiliate_commissions c ON c.affiliate_id = a.id AND c.created_at >= ${s} AND c.created_at < ${e}
      AND c.reversed_at IS NULL AND c.status NOT IN ('reversed', 'void_inactive')
    WHERE a.status IN ('approved', 'paused') AND (${scope === null} OR a.id = ANY(${ids(scope)}::text[]))
    GROUP BY a.id ORDER BY sales DESC, a.created_at
  `) as Row[]
  return rows.map((r) => {
    const orders = n(r.orders), clicks = n(r.clicks)
    return {
      id: r.id as string, name: `${r.first_name ?? ''} ${r.last_name ?? ''}`.trim() || (r.code as string), code: r.code as string, tier: r.tier as string,
      sales: round2(n(r.sales)), newSales: round2(n(r.new_sales)), renewalSales: round2(n(r.renewal_sales)), orders,
      commission: round2(n(r.commission)), overrides: round2(n(r.overrides)), clicks,
      conversion: clicks > 0 ? Math.round((orders / clicks) * 1000) / 10 : 0,
    }
  })
}

// CSV with every cell quoted; leading = + - @ are neutralised so a spreadsheet never runs them as formulas.
export function toCsv(header: string[], rows: (string | number | null)[][]): string {
  const cell = (v: string | number | null) => {
    let s = v == null ? '' : String(v)
    if (/^[=+\-@\t\r]/.test(s) && typeof v !== 'number') s = `'${s}`
    return `"${s.replace(/"/g, '""')}"`
  }
  return [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n'
}

// ── settings ──
export interface HqSettings extends ProgramSettings { partner_price: PartnerPrice }

export async function loadHqSettings(): Promise<HqSettings> {
  const raw = (await getAffiliateSettings()) as Partial<HqSettings>
  return { ...FALLBACK_SETTINGS, partner_price: DEFAULT_SETTINGS.partner_price as PartnerPrice, ...raw }
}

const num = (v: unknown, lo: number, hi: number, what: string) => {
  const x = Number(v)
  if (!Number.isFinite(x) || x < lo || x > hi) throw new Error(`${what} must be between ${lo} and ${hi}.`)
  return x
}

// Validate + save the whole settings form. Tier KEYS are fixed (partners are stored against them);
// labels, thresholds and rates are editable. Thresholds must rise and the first must be 0.
export async function saveHqSettings(input: {
  tiers: { key: string; label: string; min: unknown; rate: unknown }[]
  l1: unknown; l2: unknown; cookieDays: unknown; pendingDays: unknown; renewalMonths: unknown
  payoutMin: unknown; payoutDay: unknown; customerPct: unknown; perCan: unknown; monthlyCap: unknown
}): Promise<void> {
  const current = await loadHqSettings()
  const tiers: Tier[] = current.tiers.map((t) => {
    const inp = input.tiers.find((x) => x.key === t.key)
    if (!inp) return t
    return { key: t.key, label: String(inp.label ?? '').trim().slice(0, 30) || t.label, min: num(inp.min, 0, 10_000_000, `${t.label} threshold`), rate: num(inp.rate, 10, 15, `${t.label} rate`) }
  })
  if (tiers.some(t => ![10, 15].includes(t.rate))) throw new Error('Commission must be 10% or 15%.')
  if (tiers[0].min !== 0) throw new Error('The first tier must start at $0.')
  for (let i = 1; i < tiers.length; i++) {
    if (tiers[i].min <= tiers[i - 1].min) throw new Error('Each tier threshold must be higher than the one before it.')
  }
  if (Number(input.l1) !== 0 || Number(input.l2) !== 0) throw new Error('Recruiting bonuses are disabled. Commission is limited to 10% or 15%.')
  const l1 = 0, l2 = 0

  await setAffiliateSetting('tiers', tiers)
  await setAffiliateSetting('overrides', { l1, l2 })
  await setAffiliateSetting('windows', {
    cookie_days: Math.round(num(input.cookieDays, 1, 365, 'Link window')),
    pending_days: Math.round(num(input.pendingDays, 0, 120, 'Return window')),
    renewal_months: Math.round(num(input.renewalMonths, 0, 120, 'Renewal months')),
  })
  await setAffiliateSetting('payout', { min: num(input.payoutMin, 0, 10_000, 'Payout minimum'), day: Math.round(num(input.payoutDay, 1, 28, 'Payout day')) })
  await setAffiliateSetting('customer_discount', { ...current.customer_discount, pct: num(input.customerPct, 0, 90, 'Customer discount') })
  await setAffiliateSetting('partner_price', { per_can: num(input.perCan, 0, 1000, 'Partner price'), monthly_cap: Math.round(num(input.monthlyCap, 0, 10_000, 'Monthly cap')) })
}

// ── reconciliation ──
// How many times Shopify says each partner's discount code was used, next to how many of their
// own sales we credited. They are not expected to be equal (a link sale uses no code; a returning
// customer can use a code without the partner being credited) — it is a sanity check that surfaces
// partners whose code is being used a lot more than we are crediting.
export interface ReconRow { id: string; name: string; code: string; shopifyUses: number | null; credited: number; gap: number | null }

export async function getReconciliation(): Promise<{ ready: boolean; rows: ReconRow[] }> {
  if (!sql) return { ready: false, rows: [] }
  await ensureAffiliateSchema()
  const partners = (await sql`
    SELECT a.id, a.first_name, a.last_name, a.code,
      (SELECT COUNT(*) FROM affiliate_commissions c WHERE c.affiliate_id = a.id AND c.kind = 'sale' AND NOT c.is_renewal) AS credited
    FROM affiliates a WHERE a.status IN ('approved', 'paused') ORDER BY a.created_at LIMIT 100
  `) as Row[]
  const ready = shopifyAdminReady()
  const rows: ReconRow[] = []
  for (const p of partners) {
    let uses: number | null = null
    if (ready) {
      try {
        const d = await adminGraphQL<{ codeDiscountNodeByCode: { codeDiscount: { asyncUsageCount?: number } } | null }>(
          `query Uses($code: String!) { codeDiscountNodeByCode(code: $code) { codeDiscount { ... on DiscountCodeBasic { asyncUsageCount } } } }`,
          { code: p.code as string },
        )
        uses = d.codeDiscountNodeByCode?.codeDiscount?.asyncUsageCount ?? null
      } catch {
        uses = null
      }
    }
    const credited = n(p.credited)
    rows.push({ id: p.id as string, name: `${p.first_name ?? ''} ${p.last_name ?? ''}`.trim() || (p.code as string), code: p.code as string, shopifyUses: uses, credited, gap: uses == null ? null : uses - credited })
  }
  return { ready, rows }
}
