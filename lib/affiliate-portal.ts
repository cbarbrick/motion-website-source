// ── MOTION Partner portal data (Phase 7) ──
// Read-only queries behind the /partners portal: this month's numbers, tier progress, sales,
// team, payouts. Everything is scoped to ONE affiliate id (the signed-in partner) and never
// exposes customer names or emails. Months are calendar months in UTC, matching the monthly jobs.

import { sql, ensureAffiliateSchema, getAffiliateSettings, DEFAULT_SETTINGS } from './affiliate-db'
import { FALLBACK_SETTINGS, resolveSaleRate, round2, type ProgramSettings, type Tier } from './affiliate-commissions'

export interface PartnerPrice { per_can: number; monthly_cap: number }
export interface PortalSettings extends ProgramSettings { partner_price: PartnerPrice }

export async function loadPortalSettings(): Promise<PortalSettings> {
  let raw: Partial<PortalSettings> = {}
  try {
    raw = (await getAffiliateSettings()) as Partial<PortalSettings>
  } catch {
    /* fall back to the defaults */
  }
  return { ...FALLBACK_SETTINGS, partner_price: DEFAULT_SETTINGS.partner_price as PartnerPrice, ...raw }
}

const n = (v: unknown) => Number(v ?? 0) || 0

export interface PortalSummary {
  monthSales: number // referred product sales this month (the tier basis)
  monthEarned: number // commission + overrides earned this month (not reversed)
  monthOrders: number
  monthClicks: number
  pending: number // inside the return window
  cleared: number // approved, waiting for the next payout
  queued: number // allocated to a payment batch, not yet paid
  paidTotal: number
  tier: Tier
  rate: number // % the partner earns on their own sales
  nextTier: Tier | null
  toNext: number // $ of sales still needed this month for the next tier
  progressPct: number // 0-100 toward the next tier
}

export async function getPortalSummary(a: Record<string, unknown>, settings: PortalSettings): Promise<PortalSummary> {
  if (!sql) throw new Error('DB not configured')
  await ensureAffiliateSchema()
  const id = a.id as string
  const m = (await sql`
    SELECT
      COALESCE(SUM(basis_amount) FILTER (WHERE kind = 'sale' AND created_at >= date_trunc('month', now())), 0) AS month_sales,
      COALESCE(SUM(amount) FILTER (WHERE created_at >= date_trunc('month', now())), 0) AS month_earned,
      COUNT(*) FILTER (WHERE kind = 'sale' AND created_at >= date_trunc('month', now())) AS month_orders,
      COALESCE(SUM(amount) FILTER (WHERE status = 'pending'), 0) AS pending,
      COALESCE(SUM(amount) FILTER (WHERE status = 'approved'), 0) AS cleared,
      COALESCE(SUM(amount) FILTER (WHERE status = 'queued'), 0) AS queued,
      COALESCE(SUM(amount) FILTER (WHERE status = 'paid'), 0) AS paid
    FROM affiliate_commissions
    WHERE affiliate_id = ${id} AND reversed_at IS NULL AND status NOT IN ('reversed', 'void_inactive')
  `) as Record<string, unknown>[]
  const c = (await sql`
    SELECT COUNT(*) AS clicks FROM affiliate_clicks
    WHERE affiliate_id = ${id} AND created_at >= date_trunc('month', now())
  `) as Record<string, unknown>[]

  const tiers = [...settings.tiers].sort((x, y) => x.min - y.min)
  const contract = a.program_version === 'athlete_15_v1'
  const imported = a.program_version === 'bixgrow_v1'
  const tier = contract ? { key: 'contract', label: 'Contract', min: 0, rate: 15 } : imported ? { key: 'bixgrow', label: String(a.source_program || 'Existing affiliate program'), min: 0, rate: Number(a.custom_rate) } : tiers.find((t) => t.key === a.tier) ?? tiers[0]
  const nextTier = contract || imported ? null : tiers[tiers.indexOf(tier) + 1] ?? null
  const monthSales = round2(n(m[0].month_sales))
  const span = nextTier ? nextTier.min - 0 : 0
  return {
    monthSales,
    monthEarned: round2(n(m[0].month_earned)),
    monthOrders: n(m[0].month_orders),
    monthClicks: n(c[0].clicks),
    pending: round2(n(m[0].pending)),
    cleared: round2(n(m[0].cleared)),
    queued: round2(n(m[0].queued)),
    paidTotal: round2(n(m[0].paid)),
    tier,
    rate: contract ? 15 : resolveSaleRate({ tier: a.tier as string, custom_rate: a.custom_rate as number | null }, settings),
    nextTier,
    toNext: nextTier ? Math.max(0, round2(nextTier.min - monthSales)) : 0,
    progressPct: nextTier && span > 0 ? Math.min(100, Math.round((monthSales / span) * 100)) : 100,
  }
}

export interface PortalSale {
  id: number
  date: string // ISO
  kind: 'sale' | 'override_l1' | 'override_l2'
  isRenewal: boolean
  basis: number
  rate: number
  amount: number
  status: string
}

// The partner's commission rows, newest first. No customer details — by design.
export async function getPortalSales(affiliateId: string, limit = 50): Promise<PortalSale[]> {
  if (!sql) return []
  await ensureAffiliateSchema()
  const rows = (await sql`
    SELECT id, created_at, kind, is_renewal, basis_amount, rate, amount, status
    FROM affiliate_commissions WHERE affiliate_id = ${affiliateId}
    ORDER BY created_at DESC, id DESC LIMIT ${limit}
  `) as Record<string, unknown>[]
  return rows.map((r) => ({
    id: n(r.id),
    date: new Date(r.created_at as string).toISOString(),
    kind: r.kind as PortalSale['kind'],
    isRenewal: !!r.is_renewal,
    basis: n(r.basis_amount),
    rate: n(r.rate),
    amount: n(r.amount),
    status: r.status as string,
  }))
}

export interface TeamMember {
  firstName: string
  code: string
  status: string
  joined: string
  monthSales: number // their referred sales this month
  yourOverride: number // what the signed-in partner earned from them this month
}

export interface PortalTeam { members: TeamMember[]; secondLevel: number; overrideMonth: number }

export async function getPortalTeam(affiliateId: string): Promise<PortalTeam> {
  if (!sql) return { members: [], secondLevel: 0, overrideMonth: 0 }
  await ensureAffiliateSchema()
  const rows = (await sql`
    SELECT r.first_name, r.code, r.status, r.created_at,
      (SELECT COALESCE(SUM(c.basis_amount), 0) FROM affiliate_commissions c
        WHERE c.affiliate_id = r.id AND c.kind = 'sale' AND c.reversed_at IS NULL
          AND c.created_at >= date_trunc('month', now())) AS month_sales,
      (SELECT COALESCE(SUM(o.amount), 0) FROM affiliate_commissions o
        JOIN affiliate_commissions s ON s.shopify_order_id = o.shopify_order_id AND s.kind = 'sale'
        WHERE o.affiliate_id = ${affiliateId} AND o.kind = 'override_l1' AND s.affiliate_id = r.id
          AND o.reversed_at IS NULL AND o.status <> 'void_inactive'
          AND o.created_at >= date_trunc('month', now())) AS your_override
    FROM affiliates r
    WHERE r.recruiter_id = ${affiliateId} AND r.status IN ('pending', 'approved')
    ORDER BY r.created_at DESC
  `) as Record<string, unknown>[]
  const lvl2 = (await sql`
    SELECT COUNT(*) AS c FROM affiliates g JOIN affiliates r ON g.recruiter_id = r.id
    WHERE r.recruiter_id = ${affiliateId} AND g.status = 'approved'
  `) as Record<string, unknown>[]
  const ov = (await sql`
    SELECT COALESCE(SUM(amount), 0) AS total FROM affiliate_commissions
    WHERE affiliate_id = ${affiliateId} AND kind IN ('override_l1', 'override_l2') AND reversed_at IS NULL
      AND status <> 'void_inactive' AND created_at >= date_trunc('month', now())
  `) as Record<string, unknown>[]
  return {
    members: rows.map((r) => ({
      firstName: (r.first_name as string) || (r.code as string),
      code: r.code as string,
      status: r.status as string,
      joined: new Date(r.created_at as string).toISOString(),
      monthSales: round2(n(r.month_sales)),
      yourOverride: round2(n(r.your_override)),
    })),
    secondLevel: n(lvl2[0].c),
    overrideMonth: round2(n(ov[0].total)),
  }
}

export interface PortalPayout { id: number; period: string; amount: number; status: string; method: string | null; paidAt: string | null }

export async function getPortalPayouts(affiliateId: string): Promise<PortalPayout[]> {
  if (!sql) return []
  await ensureAffiliateSchema()
  const rows = (await sql`
    SELECT id, period, amount, status, method, paid_at FROM affiliate_payouts
    WHERE affiliate_id = ${affiliateId} ORDER BY created_at DESC, id DESC
  `) as Record<string, unknown>[]
  return rows.map((r) => ({
    id: n(r.id),
    period: r.period as string,
    amount: n(r.amount),
    status: r.status as string,
    method: (r.method as string | null) ?? null,
    paidAt: r.paid_at ? new Date(r.paid_at as string).toISOString() : null,
  }))
}

// The next payout date: the configured day of this month, or next month once it has passed.
export function nextPayoutDate(day: number, now = new Date()): Date {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), day))
  if (now.getUTCDate() > day) d.setUTCMonth(d.getUTCMonth() + 1)
  return d
}

// ── settings the partner can edit themselves ──
export async function updatePartnerProfile(
  affiliateId: string,
  p: { phone?: string; instagram?: string; tiktok?: string; payoutMethod?: string; payoutEmail?: string },
): Promise<void> {
  if (!sql) throw new Error('DB not configured')
  const clean = (v: string | undefined, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : null)
  const handle = (v: string | undefined) => clean(v, 60)?.replace(/^@+/, '').replace(/\s+/g, '') ?? null
  const method = p.payoutMethod && ['paypal', 'bank', 'venmo', 'cashapp'].includes(p.payoutMethod) ? p.payoutMethod : null
  await sql`
    UPDATE affiliates SET phone = ${clean(p.phone, 30)}, instagram = ${handle(p.instagram)}, tiktok = ${handle(p.tiktok)},
      payout_method = ${method}, payout_email = ${clean(p.payoutEmail, 160) || null}
    WHERE id = ${affiliateId}
  `
}

// ── partner-price ("stash") usage ──
export async function getStashCansThisMonth(affiliateId: string): Promise<number> {
  if (!sql) return 0
  await ensureAffiliateSchema()
  const rows = (await sql`
    SELECT COALESCE(SUM(cans), 0) AS cans FROM affiliate_stash_orders
    WHERE affiliate_id = ${affiliateId} AND created_at >= date_trunc('month', now())
  `) as Record<string, unknown>[]
  return n(rows[0].cans)
}
