import { sql, ensureAffiliateSchema } from './affiliate-db'

// Offline, owner-authorized migration only. This module has no HTTP route and sends no email.
// Prepared input is validated against the CSV exports and Shopify order IDs before calling it.
export interface BixgrowImport {
  checksum: string
  summary: Record<string, unknown>
  accounts: Record<string, unknown>[]
  aliases: Record<string, unknown>[]
  profiles: Record<string, unknown>[]
  commissions: Record<string, unknown>[]
  locks: Record<string, unknown>[]
}

export async function importBixgrow(data: BixgrowImport) {
  if (!sql) throw new Error('Affiliate database unavailable')
  if (!/^[a-f0-9]{64}$/.test(data.checksum) || !data.accounts.length) throw new Error('Validated import required')
  const ids = new Set<string>(), emails = new Set<string>(), codes = new Set<string>()
  for (const a of data.accounts) {
    if (!a.id || ids.has(String(a.id)) || emails.has(String(a.email)) || codes.has(String(a.code)) ||
      !['approved', 'denied'].includes(String(a.status)) || !Number.isFinite(Number(a.custom_rate)) ||
      Number(a.custom_rate) < 0 || Number(a.custom_rate) > 100) throw new Error('Invalid or duplicate imported account')
    ids.add(String(a.id)); emails.add(String(a.email)); codes.add(String(a.code))
  }
  const orders = new Set<string>()
  for (const c of data.commissions) {
    if (!ids.has(String(c.affiliate_id)) || !/^\d+$/.test(String(c.shopify_order_id)) ||
      orders.has(String(c.shopify_order_id)) || !['approved', 'reversed'].includes(String(c.status)) ||
      !Number.isFinite(Number(c.amount)) || Number(c.amount) < 0) throw new Error('Invalid commission mapping')
    orders.add(String(c.shopify_order_id))
  }
  for (const a of data.aliases) {
    if (!ids.has(String(a.affiliate_id)) || codes.has(String(a.code))) throw new Error('Conflicting coupon alias')
    codes.add(String(a.code))
  }
  await ensureAffiliateSchema()
  // One statement: any conflict rolls back every account, balance, alias, relationship and audit row.
  // Re-running the identical batch does nothing and cannot overwrite subsequent profile changes.
  return sql`WITH batch AS (
    INSERT INTO affiliate_migration_batches (checksum, source, summary)
    VALUES (${data.checksum}, 'BixGrow', ${JSON.stringify(data.summary)}::jsonb)
    ON CONFLICT DO NOTHING RETURNING checksum
  ), accounts AS (
    INSERT INTO affiliates (id, code, email, first_name, last_name, phone, instagram, tiktok,
      tier, custom_rate, status, payout_method, payout_email, created_at, approved_at, program_version, source_program)
    SELECT a.id, a.code, a.email, a.first_name, a.last_name, a.phone, a.instagram, a.tiktok,
      'bixgrow', a.custom_rate, a.status, NULLIF(a.payout_method, ''), NULLIF(a.payout_email, ''),
      a.created_at, NULL, 'bixgrow_v1', a.source_program
    FROM jsonb_to_recordset(${JSON.stringify(data.accounts)}::jsonb) AS a(id text, code text, email text,
      first_name text, last_name text, phone text, instagram text, tiktok text, custom_rate numeric,
      status text, payout_method text, payout_email text, created_at timestamptz, source_program text)
    CROSS JOIN batch RETURNING id
  ), profiles AS (
    INSERT INTO affiliate_source_profiles (affiliate_id, source, profile, batch_checksum)
    SELECT p.affiliate_id, 'BixGrow', p.profile, batch.checksum
    FROM jsonb_to_recordset(${JSON.stringify(data.profiles)}::jsonb) AS p(affiliate_id text, profile jsonb)
    JOIN accounts ON accounts.id = p.affiliate_id CROSS JOIN batch RETURNING affiliate_id
  ), aliases AS (
    INSERT INTO affiliate_code_aliases (code, affiliate_id, source)
    SELECT a.code, a.affiliate_id, 'BixGrow'
    FROM jsonb_to_recordset(${JSON.stringify(data.aliases)}::jsonb) AS a(code text, affiliate_id text)
    JOIN accounts ON accounts.id = a.affiliate_id RETURNING code
  ), commissions AS (
    INSERT INTO affiliate_commissions (shopify_order_id, affiliate_id, customer_email, kind, basis_amount,
      rate, amount, tier, is_renewal, status, created_at, approve_at, reversed_at, adjust_note)
    SELECT c.shopify_order_id, c.affiliate_id, c.customer_email, 'sale', c.basis_amount,
      c.rate, c.amount, c.tier, c.is_renewal, c.status, c.created_at, NULL,
      CASE WHEN c.status = 'reversed' THEN c.created_at ELSE NULL END,
      CASE WHEN c.status = 'reversed' THEN 'Rejected in BixGrow; not payable. ' ELSE 'Unpaid approved BixGrow commission. ' END || c.source_order
    FROM jsonb_to_recordset(${JSON.stringify(data.commissions)}::jsonb) AS c(shopify_order_id text,
      affiliate_id text, customer_email text, basis_amount numeric, rate numeric, amount numeric,
      tier text, is_renewal boolean, status text, created_at timestamptz, source_order text)
    JOIN accounts ON accounts.id = c.affiliate_id RETURNING id
  ), locks AS (
    INSERT INTO affiliate_customer_locks (email, affiliate_id, first_order_id, locked_at)
    SELECT l.email, l.affiliate_id, l.first_order_id, l.locked_at
    FROM jsonb_to_recordset(${JSON.stringify(data.locks)}::jsonb) AS l(email text, affiliate_id text, first_order_id text, locked_at timestamptz)
    JOIN accounts ON accounts.id = l.affiliate_id RETURNING email
  ) SELECT (SELECT COUNT(*)::int FROM accounts) AS accounts,
    (SELECT COUNT(*)::int FROM profiles) AS profiles, (SELECT COUNT(*)::int FROM aliases) AS aliases,
    (SELECT COUNT(*)::int FROM commissions) AS commissions, (SELECT COUNT(*)::int FROM locks) AS customer_locks`
}
