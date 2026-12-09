import { entryRate, SUBSCRIPTION_ENTRIES_PER_DOLLAR } from './campaign'
import { neon } from '@neondatabase/serverless'

// ── MOTION Urus Giveaway — entry ledger (Neon Postgres) ──
// Our own source of truth for entries, independent of ViralSweep. Every PAID Shopify order
// (including Recharge subscription renewals) is recorded and converted to Urus entries.
//
// 50 entries per whole $1 of subscription spend, plus capsule/merch spend once
// the same checkout email has a paid subscription. Before tax/shipping, after discounts.

// Rate export retained for the admin summary; the giveaway dates gate eligibility.
export const ENTRIES_PER_DOLLAR = SUBSCRIPTION_ENTRIES_PER_DOLLAR
export const ENTRY_BASIS = 'subtotal'

const url = process.env.DATABASE_URL
export const sql = url ? neon(url) : null
export const dbReady = () => !!sql

// Per David's Official-Rules math: floor to WHOLE DOLLARS first, then multiply.
// e.g. a $29.28 subtotal = floor(29.28) * 50 = 1450 entries.
export function entriesFor(subtotal: number, _total: number, orderedAt: Date): number {
  return Number.isFinite(subtotal) ? Math.max(0, Math.floor(subtotal)) * entryRate(orderedAt) : 0
}

let schemaReady = false
// Lazily create tables on first use so we never need a separate migration step.
export async function ensureSchema(): Promise<void> {
  if (!sql || schemaReady) return
  await sql`CREATE TABLE IF NOT EXISTS entrants (
    email          text PRIMARY KEY,
    first_name     text,
    last_name      text,
    phone          text,
    total_entries  integer NOT NULL DEFAULT 0,
    total_spend    numeric(12,2) NOT NULL DEFAULT 0,
    order_count    integer NOT NULL DEFAULT 0,
    first_seen     timestamptz NOT NULL DEFAULT now(),
    last_order_at  timestamptz
  )`
  await sql`CREATE TABLE IF NOT EXISTS orders (
    shopify_order_id text PRIMARY KEY,
    order_name       text,
    email            text NOT NULL,
    subtotal         numeric(12,2) NOT NULL DEFAULT 0,
    total            numeric(12,2) NOT NULL DEFAULT 0,
    currency         text,
    entries          integer NOT NULL DEFAULT 0,
    is_subscription  boolean NOT NULL DEFAULT false,
    order_created_at timestamptz,
    processed_at     timestamptz NOT NULL DEFAULT now()
  )`
  await sql`CREATE INDEX IF NOT EXISTS orders_email_idx ON orders(email)`
  // NULL preserves existing awards: old rows lack the line-item breakdown needed
  // to safely recalculate them. New rows snapshot their campaign rate at order time.
  await sql`ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS subscription_subtotal numeric(12,2),
    ADD COLUMN IF NOT EXISTS subscriber_product_subtotal numeric(12,2),
    ADD COLUMN IF NOT EXISTS entry_rate integer`
  schemaReady = true
}

export interface RecordOrderInput {
  shopifyOrderId: string
  orderName?: string | null
  email: string
  firstName?: string | null
  lastName?: string | null
  phone?: string | null
  subtotal: number
  total: number
  currency?: string | null
  isSubscription?: boolean
  subscriptionSubtotal: number
  subscriberProductSubtotal: number
  orderCreatedAt?: string | null
}

// Award and update totals atomically. Reconcile this email's new-policy orders so
// a delayed subscription webhook also unlocks purchases made after that subscription.
// Earlier purchases remain ineligible. Retries never double-count or rewrite old awards.
export async function recordOrder(o: RecordOrderInput): Promise<{ counted: boolean; entries: number }> {
  if (!sql) return { counted: false, entries: 0 }
  await ensureSchema()
  const email = o.email.trim().toLowerCase()
  const orderedAt = new Date(o.orderCreatedAt ?? '')
  if (!Number.isFinite(orderedAt.getTime())) throw new Error('Order requires a valid created_at timestamp')
  if (!email || !o.shopifyOrderId) throw new Error('Order requires an email and order ID')
  for (const amount of [o.subtotal, o.total, o.subscriptionSubtotal, o.subscriberProductSubtotal]) {
    if (!Number.isFinite(amount) || amount < 0) throw new Error('Order requires valid nonnegative spend')
  }
  if (!o.isSubscription && o.subscriptionSubtotal > 0) throw new Error('Subscription spend requires a subscription line')
  const rate = entryRate(orderedAt)

  const [inserted, , , awarded] = await sql.transaction([
    sql`INSERT INTO orders (shopify_order_id, order_name, email, subtotal, total, currency,
      entries, is_subscription, order_created_at, subscription_subtotal, subscriber_product_subtotal, entry_rate)
    VALUES (${o.shopifyOrderId}, ${o.orderName ?? null}, ${email}, ${o.subtotal}, ${o.total},
            ${o.currency ?? 'USD'}, 0, ${o.isSubscription ?? false}, ${orderedAt.toISOString()},
            ${o.subscriptionSubtotal}, ${o.subscriberProductSubtotal}, ${rate})
    ON CONFLICT (shopify_order_id) DO NOTHING
    RETURNING shopify_order_id`,
    sql`UPDATE orders AS purchase SET entries = purchase.entry_rate * floor(
      purchase.subscription_subtotal + CASE WHEN EXISTS (
        SELECT 1 FROM orders AS subscription
        WHERE subscription.email = purchase.email AND subscription.is_subscription = true
          AND subscription.order_created_at <= purchase.order_created_at
      ) THEN purchase.subscriber_product_subtotal ELSE 0 END
    )::integer
    WHERE purchase.email = ${email} AND purchase.entry_rate IS NOT NULL`,
    sql`
    INSERT INTO entrants (email, first_name, last_name, phone, total_entries, total_spend, order_count, last_order_at)
    SELECT ${email}, ${o.firstName ?? null}, ${o.lastName ?? null}, ${o.phone ?? null},
      COALESCE(sum(entries), 0), COALESCE(sum(subtotal), 0), count(*), max(order_created_at)
    FROM orders WHERE email = ${email}
    HAVING count(*) > 0
    ON CONFLICT (email) DO UPDATE SET
      total_entries = EXCLUDED.total_entries,
      total_spend   = EXCLUDED.total_spend,
      order_count   = EXCLUDED.order_count,
      last_order_at = EXCLUDED.last_order_at,
      first_name    = COALESCE(entrants.first_name, EXCLUDED.first_name),
      last_name     = COALESCE(entrants.last_name, EXCLUDED.last_name),
      phone         = COALESCE(entrants.phone, EXCLUDED.phone)`,
    sql`SELECT entries FROM orders WHERE shopify_order_id = ${o.shopifyOrderId}`,
  ], { isolationLevel: 'Serializable' })
  // Serialization failures propagate to the webhook's 500 response for retry.
  return { counted: inserted.length > 0, entries: Number(awarded[0]?.entries ?? 0) }
}

export interface EntrantSummary {
  email: string
  entries: number
  spend: number
  orders: number
  lastOrderAt: string | null
}

export async function getEntrant(email: string): Promise<EntrantSummary | null> {
  if (!sql) return null
  await ensureSchema()
  const rows = await sql`
    SELECT email, total_entries, total_spend, order_count, last_order_at
    FROM entrants WHERE email = ${email.trim().toLowerCase()}
  `
  if (!rows.length) return null
  const r = rows[0] as Record<string, unknown>
  return {
    email: r.email as string,
    entries: Number(r.total_entries),
    spend: Number(r.total_spend),
    orders: Number(r.order_count),
    lastOrderAt: (r.last_order_at as string) ?? null,
  }
}

export interface LedgerTotals {
  entrants: number
  orders: number
  entries: number
  spend: number
}

export async function getTotals(): Promise<LedgerTotals> {
  if (!sql) return { entrants: 0, orders: 0, entries: 0, spend: 0 }
  await ensureSchema()
  const rows = await sql`
    SELECT
      (SELECT count(*) FROM entrants)                       AS entrants,
      (SELECT count(*) FROM orders)                         AS orders,
      (SELECT COALESCE(sum(total_entries),0) FROM entrants) AS entries,
      (SELECT COALESCE(sum(total_spend),0) FROM entrants)   AS spend
  `
  const r = rows[0] as Record<string, unknown>
  return {
    entrants: Number(r.entrants),
    orders: Number(r.orders),
    entries: Number(r.entries),
    spend: Number(r.spend),
  }
}

export async function getTopEntrants(limit = 50): Promise<EntrantSummary[]> {
  if (!sql) return []
  await ensureSchema()
  const rows = await sql`
    SELECT email, total_entries, total_spend, order_count, last_order_at
    FROM entrants ORDER BY total_entries DESC, total_spend DESC LIMIT ${limit}
  `
  return (rows as Record<string, unknown>[]).map((r) => ({
    email: r.email as string,
    entries: Number(r.total_entries),
    spend: Number(r.total_spend),
    orders: Number(r.order_count),
    lastOrderAt: (r.last_order_at as string) ?? null,
  }))
}

// All entrants for CSV export (ASP join feed).
export async function getAllEntrants(): Promise<Record<string, unknown>[]> {
  if (!sql) return []
  await ensureSchema()
  const rows = await sql`
    SELECT email, first_name, last_name, phone, total_entries, total_spend, order_count, first_seen, last_order_at
    FROM entrants ORDER BY total_entries DESC
  `
  return rows as Record<string, unknown>[]
}
