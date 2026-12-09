// ── Fraud flags (Phase 8) ──
// Orders that look off are FLAGGED for a human, never auto-punished. While a flag is open, that
// order's commission will not clear for payout. An admin then clears it (released) or confirms
// it (that order's commission is reversed).

import { sql, ensureAffiliateSchema } from './affiliate-db'

export const FLAG_REASONS: Record<string, string> = {
  self_purchase: 'Partner bought through their own link or code',
  same_last_name: 'Buyer shares the partner’s last name',
  refund_rate: 'High refund rate',
  order_burst: 'Unusual burst of orders',
}

// Idempotent per (order, partner, reason).
export async function raiseFlag(shopifyOrderId: string, affiliateId: string, reason: string, detail = ''): Promise<void> {
  if (!sql) return
  try {
    await sql`
      INSERT INTO affiliate_fraud_flags (shopify_order_id, affiliate_id, reason, detail)
      VALUES (${shopifyOrderId}, ${affiliateId}, ${reason}, ${detail.slice(0, 300)})
      ON CONFLICT (shopify_order_id, affiliate_id, reason) DO NOTHING
    `
  } catch {
    /* flagging is best-effort */
  }
}

// Pattern checks that need history rather than a single order. Run daily by the cron job.
export async function scanFraud(now = new Date()): Promise<{ raised: number }> {
  if (!sql) return { raised: 0 }
  await ensureAffiliateSchema()
  const period = now.toISOString().slice(0, 7)
  let raised = 0

  // 1. Refund rate: 5+ sales in 60 days with more than 30% of them refunded.
  const refunds = (await sql`
    SELECT affiliate_id, COUNT(*)::int AS total, COUNT(*) FILTER (WHERE reversed_at IS NOT NULL OR status = 'reversed')::int AS refunded
    FROM affiliate_commissions WHERE kind = 'sale' AND created_at > ${new Date(now.getTime() - 60 * 86_400_000).toISOString()}
    GROUP BY affiliate_id
  `) as { affiliate_id: string; total: number; refunded: number }[]
  for (const r of refunds) {
    if (r.total >= 5 && r.refunded / r.total > 0.3) {
      await raiseFlag(`scan:refund:${period}`, r.affiliate_id, 'refund_rate', `${r.refunded} of ${r.total} sales refunded in the last 60 days`)
      raised++
    }
  }

  // 2. Burst: 10 or more sales inside 24 hours.
  const bursts = (await sql`
    SELECT affiliate_id, COUNT(*)::int AS n FROM affiliate_commissions
    WHERE kind = 'sale' AND created_at > ${new Date(now.getTime() - 86_400_000).toISOString()}
    GROUP BY affiliate_id
  `) as { affiliate_id: string; n: number }[]
  for (const b of bursts) {
    if (b.n >= 10) {
      await raiseFlag(`scan:burst:${now.toISOString().slice(0, 10)}`, b.affiliate_id, 'order_burst', `${b.n} sales in 24 hours`)
      raised++
    }
  }
  return { raised }
}

export async function listFlags(status = 'open', scope: string[] | null = null) {
  if (!sql) return []
  await ensureAffiliateSchema()
  return (await sql`
    SELECT f.id, f.shopify_order_id, f.reason, f.detail, f.status, f.created_at, f.resolved_by, f.resolved_at,
           a.id AS affiliate_id, a.code, a.first_name, a.last_name,
           (SELECT COALESCE(SUM(c.amount), 0) FROM affiliate_commissions c WHERE c.shopify_order_id = f.shopify_order_id) AS at_stake
    FROM affiliate_fraud_flags f JOIN affiliates a ON a.id = f.affiliate_id
    WHERE f.status = ${status} AND (${scope === null} OR a.id = ANY(${scope ?? []}::text[]))
    ORDER BY f.created_at DESC LIMIT 200
  `) as Record<string, unknown>[]
}

// 'cleared' releases the order; 'confirmed' reverses every commission on it (not ones already paid).
export async function resolveFlag(id: number, outcome: 'cleared' | 'confirmed', by: string): Promise<{ reversed: number }> {
  if (!sql) throw new Error('DB not configured')
  const rows = (await sql`
    UPDATE affiliate_fraud_flags SET status = ${outcome}, resolved_by = ${by}, resolved_at = now()
    WHERE id = ${id} AND status = 'open' RETURNING shopify_order_id
  `) as { shopify_order_id: string }[]
  if (!rows[0]) throw new Error('That flag was already handled.')
  let reversed = 0
  if (outcome === 'confirmed' && !rows[0].shopify_order_id.startsWith('scan:')) {
    const r = (await sql`
      WITH locked AS MATERIALIZED (
        SELECT id, amount, payout_id FROM affiliate_commissions
        WHERE shopify_order_id = ${rows[0].shopify_order_id} AND status IN ('pending', 'approved', 'queued') FOR UPDATE
      ), reversed AS (
        UPDATE affiliate_commissions c SET status = 'reversed', reversed_at = now(), adjust_note = ${'Fraud confirmed by ' + by}
        FROM locked l WHERE c.id = l.id RETURNING c.id, l.amount, l.payout_id
      ), batches AS (
        UPDATE affiliate_payouts p SET amount = GREATEST(0, p.amount - r.amount)
        FROM (SELECT payout_id, SUM(amount) AS amount FROM reversed GROUP BY payout_id) r
        WHERE p.id = r.payout_id AND p.status = 'pending' RETURNING p.id
      ) SELECT id FROM reversed
    `) as unknown[]
    reversed = r.length
  }
  return { reversed }
}
