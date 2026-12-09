import { neon } from '@neondatabase/serverless'

// ── MOTION Affiliate System — database layer (Phase 1) ──
// Custom, tiered affiliate program with 2-level recruiting overrides. Lives in the same Neon
// project as the giveaway ledger (its own tables), but NEVER touches the giveaway tables/webhook.
// Dev runs against the Neon `dev` branch; prod uses the main branch via DATABASE_URL.
//
// RULE: every rate/threshold/window is an editable row in `affiliate_settings` (seeded with the
// proposals from the Jules call), so meeting decisions are config changes, not rebuilds.

const url = process.env.AFFILIATE_DATABASE_URL || process.env.DATABASE_URL
export const sql = url ? neon(url) : null
export const affDbReady = () => !!sql

// Default program settings (the proposals to settle with Jules). Seeded once; editable after.
export const DEFAULT_SETTINGS: Record<string, unknown> = {
  tiers: [
    { key: 'motion', label: 'Motion', min: 0, rate: 15 },
    { key: 'momentum', label: 'Momentum', min: 500, rate: 15 },
    { key: 'velocity', label: 'Velocity', min: 2500, rate: 15 },
    { key: 'limitless', label: 'Limitless', min: 10000, rate: 15 },
  ],
  overrides: { l1: 0, l2: 0 }, // % override on recruits (level 1 direct, level 2 one deeper)
  windows: { cookie_days: 30, pending_days: 30, renewal_months: 12 },
  payout: { min: 25, day: 15 }, // monthly on the 15th; $25 minimum, rolls over
  customer_discount: { pct: 15, first_order_only: true, new_customers_only: true },
  // What a partner pays for their own product in the portal shop, and how many cans a month
  // they can buy at that price (0 = no cap).
  partner_price: { per_can: 6, monthly_cap: 12 },
}

let schemaReady = false
export async function ensureAffiliateSchema(): Promise<void> {
  if (!sql || schemaReady) return
  // affiliates — one row per partner. recruiter_id is the level-1 recruiter (the tree is derived by
  // walking recruiter_id twice; overrides never go deeper than level 2).
  await sql`CREATE TABLE IF NOT EXISTS affiliates (
    id            text PRIMARY KEY,
    code          text UNIQUE NOT NULL,
    email         text UNIQUE NOT NULL,
    first_name    text,
    last_name     text,
    phone         text,
    instagram     text,
    tier          text NOT NULL DEFAULT 'motion',
    custom_rate   numeric(5,2),
    recruiter_id  text REFERENCES affiliates(id),
    status        text NOT NULL DEFAULT 'pending',
    shopify_price_rule_id    text,
    shopify_discount_code_id text,
    payout_method text,
    payout_email  text,
    w9_on_file    boolean NOT NULL DEFAULT false,
    notes         text,
    created_at    timestamptz NOT NULL DEFAULT now(),
    approved_at   timestamptz
  )`
  await sql`CREATE INDEX IF NOT EXISTS affiliates_recruiter_idx ON affiliates(recruiter_id)`

  // Editable program config (key -> JSON).
  await sql`CREATE TABLE IF NOT EXISTS affiliate_settings (
    key        text PRIMARY KEY,
    value      jsonb NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
  )`

  // Referral-link clicks (attribution analytics).
  await sql`CREATE TABLE IF NOT EXISTS affiliate_clicks (
    id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code         text NOT NULL,
    affiliate_id text REFERENCES affiliates(id),
    landing      text,
    referrer     text,
    user_agent   text,
    created_at   timestamptz NOT NULL DEFAULT now()
  )`
  await sql`CREATE INDEX IF NOT EXISTS affiliate_clicks_code_idx ON affiliate_clicks(code)`

  // Lifetime customer lock — first credited order ties a customer (by email) to an affiliate.
  await sql`CREATE TABLE IF NOT EXISTS affiliate_customer_locks (
    email          text PRIMARY KEY,
    affiliate_id   text NOT NULL REFERENCES affiliates(id),
    first_order_id text,
    locked_at      timestamptz NOT NULL DEFAULT now()
  )`

  // Commissions — direct sale + L1/L2 overrides, one row each; idempotent per (order, affiliate, kind).
  await sql`CREATE TABLE IF NOT EXISTS affiliate_commissions (
    id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    shopify_order_id text NOT NULL,
    affiliate_id     text NOT NULL REFERENCES affiliates(id),
    customer_email   text,
    kind             text NOT NULL,
    basis_amount     numeric(12,2) NOT NULL DEFAULT 0,
    rate             numeric(5,2) NOT NULL DEFAULT 0,
    amount           numeric(12,2) NOT NULL DEFAULT 0,
    tier             text,
    is_renewal       boolean NOT NULL DEFAULT false,
    status           text NOT NULL DEFAULT 'pending',
    created_at       timestamptz NOT NULL DEFAULT now(),
    approve_at       timestamptz,
    reversed_at      timestamptz
  )`
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS affiliate_commissions_uniq ON affiliate_commissions(shopify_order_id, affiliate_id, kind)`
  await sql`CREATE INDEX IF NOT EXISTS affiliate_commissions_aff_idx ON affiliate_commissions(affiliate_id, status)`

  // One adjustment per Shopify refund and commission. Replayed deliveries cannot
  // decrement the same commission twice; inserted with the adjustment atomically.
  await sql`CREATE TABLE IF NOT EXISTS affiliate_refund_adjustments (
    shopify_refund_id text NOT NULL,
    commission_id bigint NOT NULL REFERENCES affiliate_commissions(id),
    refunded_product_amount numeric(12,2) NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (shopify_refund_id, commission_id)
  )`
  await sql`CREATE TABLE IF NOT EXISTS affiliate_order_cancellations (
    shopify_order_id text PRIMARY KEY, received_at timestamptz NOT NULL DEFAULT now()
  )`
  await sql`CREATE TABLE IF NOT EXISTS affiliate_refund_events (
    shopify_refund_id text PRIMARY KEY, shopify_order_id text NOT NULL,
    product_amount numeric(12,2) NOT NULL, lines jsonb,
    received_at timestamptz NOT NULL DEFAULT now()
  )`
  await sql`CREATE INDEX IF NOT EXISTS affiliate_refund_events_order_idx ON affiliate_refund_events(shopify_order_id)`

  // Payout batches (monthly).
  await sql`CREATE TABLE IF NOT EXISTS affiliate_payouts (
    id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    affiliate_id text NOT NULL REFERENCES affiliates(id),
    period       text NOT NULL,
    amount       numeric(12,2) NOT NULL DEFAULT 0,
    status       text NOT NULL DEFAULT 'pending',
    method       text,
    paid_at      timestamptz,
    created_at   timestamptz NOT NULL DEFAULT now()
  )`

  // Phase 6 — application details captured by the apply form.
  await sql`ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS tiktok text`
  await sql`ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS audience text`
  await sql`ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS about text`
  await sql`ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS agreed_terms_at timestamptz`

  // Phase 6 — email one-time login codes (only the hash is stored) + portal sessions.
  await sql`CREATE TABLE IF NOT EXISTS affiliate_login_codes (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email      text NOT NULL,
    code_hash  text NOT NULL,
    attempts   integer NOT NULL DEFAULT 0,
    expires_at timestamptz NOT NULL,
    used_at    timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
  )`
  await sql`CREATE INDEX IF NOT EXISTS affiliate_login_codes_email_idx ON affiliate_login_codes(email, created_at)`
  await sql`CREATE TABLE IF NOT EXISTS affiliate_sessions (
    token_hash   text PRIMARY KEY,
    affiliate_id text NOT NULL REFERENCES affiliates(id),
    expires_at   timestamptz NOT NULL,
    created_at   timestamptz NOT NULL DEFAULT now()
  )`

  // Phase 7 — partner portal: blueprint progress + partner-price ("stash") orders.
  await sql`ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS stash_code text`
  await sql`ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS stash_discount_id text`
  await sql`CREATE TABLE IF NOT EXISTS affiliate_blueprint_progress (
    affiliate_id text NOT NULL REFERENCES affiliates(id),
    step         text NOT NULL,
    done_at      timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (affiliate_id, step)
  )`
  await sql`CREATE TABLE IF NOT EXISTS affiliate_stash_orders (
    shopify_order_id text PRIMARY KEY,
    affiliate_id     text NOT NULL REFERENCES affiliates(id),
    cans             integer NOT NULL DEFAULT 0,
    created_at       timestamptz NOT NULL DEFAULT now()
  )`

  // Phase 8 — admin panel: admins/managers, sessions, audit trail, content, fraud review.
  await sql`CREATE TABLE IF NOT EXISTS affiliate_admins (
    email              text PRIMARY KEY,
    role               text NOT NULL DEFAULT 'manager',
    scope_affiliate_id text REFERENCES affiliates(id),
    name               text,
    created_at         timestamptz NOT NULL DEFAULT now()
  )`
  await sql`CREATE TABLE IF NOT EXISTS affiliate_admin_sessions (
    token_hash text PRIMARY KEY,
    email      text NOT NULL,
    expires_at timestamptz NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  )`
  await sql`CREATE TABLE IF NOT EXISTS affiliate_audit_log (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    actor      text NOT NULL,
    action     text NOT NULL,
    target     text,
    detail     jsonb,
    created_at timestamptz NOT NULL DEFAULT now()
  )`
  await sql`CREATE TABLE IF NOT EXISTS affiliate_announcements (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    title      text NOT NULL,
    body       text NOT NULL DEFAULT '',
    active     boolean NOT NULL DEFAULT true,
    created_by text,
    created_at timestamptz NOT NULL DEFAULT now()
  )`
  await sql`CREATE TABLE IF NOT EXISTS affiliate_resources (
    id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    kind         text NOT NULL DEFAULT 'link',
    title        text NOT NULL,
    description  text NOT NULL DEFAULT '',
    folder       text NOT NULL DEFAULT 'General',
    url          text NOT NULL,
    storage_path text,
    mime         text,
    size         bigint,
    created_at   timestamptz NOT NULL DEFAULT now()
  )`
  // Orders held for a human to look at. Open flags stop that order's commission from clearing.
  await sql`CREATE TABLE IF NOT EXISTS affiliate_fraud_flags (
    id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    shopify_order_id text NOT NULL DEFAULT '',
    affiliate_id     text NOT NULL REFERENCES affiliates(id),
    reason           text NOT NULL,
    detail           text NOT NULL DEFAULT '',
    status           text NOT NULL DEFAULT 'open',
    resolved_by      text,
    resolved_at      timestamptz,
    created_at       timestamptz NOT NULL DEFAULT now()
  )`
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS affiliate_fraud_flags_uniq ON affiliate_fraud_flags(shopify_order_id, affiliate_id, reason)`
  // One row per automatic email ever sent, so none is sent twice.
  await sql`CREATE TABLE IF NOT EXISTS affiliate_email_log (
    affiliate_id text NOT NULL REFERENCES affiliates(id),
    kind         text NOT NULL,
    ref          text NOT NULL DEFAULT '',
    sent_at      timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (affiliate_id, kind, ref)
  )`
  await sql`ALTER TABLE affiliate_payouts ADD COLUMN IF NOT EXISTS paid_by text`
  await sql`ALTER TABLE affiliate_payouts ADD COLUMN IF NOT EXISTS note text`
  await sql`ALTER TABLE affiliate_commissions ADD COLUMN IF NOT EXISTS adjust_note text`
  await sql`ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS program_version text`
  await sql`ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS source_program text`
  await sql`CREATE TABLE IF NOT EXISTS affiliate_code_aliases (
    code text PRIMARY KEY, affiliate_id text NOT NULL REFERENCES affiliates(id), source text NOT NULL
  )`
  // Import provenance is separate from portal/account responses. No tax identifiers are imported.
  await sql`CREATE TABLE IF NOT EXISTS affiliate_migration_batches (
    checksum text PRIMARY KEY, source text NOT NULL, summary jsonb NOT NULL,
    imported_at timestamptz NOT NULL DEFAULT now()
  )`
  await sql`CREATE TABLE IF NOT EXISTS affiliate_source_profiles (
    affiliate_id text PRIMARY KEY REFERENCES affiliates(id), source text NOT NULL,
    profile jsonb NOT NULL, batch_checksum text NOT NULL REFERENCES affiliate_migration_batches(checksum)
  )`
  await sql`ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS application_consent jsonb`
  await sql`ALTER TABLE affiliate_commissions ADD COLUMN IF NOT EXISTS payout_id bigint`
  await sql`CREATE TABLE IF NOT EXISTS affiliate_agreements (
    id text PRIMARY KEY, affiliate_id text UNIQUE NOT NULL REFERENCES affiliates(id),
    version text NOT NULL, document text NOT NULL, document_hash text NOT NULL, details jsonb NOT NULL,
    state text NOT NULL DEFAULT 'draft', company_signature jsonb, athlete_signature jsonb,
    activated_at timestamptz, initial_term_end_at timestamptz, partnership_end_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
  )`
  await sql`CREATE TABLE IF NOT EXISTS affiliate_commission_periods (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, agreement_id text NOT NULL REFERENCES affiliate_agreements(id),
    starts_at timestamptz NOT NULL, ends_at timestamptz, source text NOT NULL
  )`
  await sql`CREATE TABLE IF NOT EXISTS affiliate_agreement_events (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, affiliate_id text NOT NULL REFERENCES affiliates(id),
    kind text NOT NULL, actor text NOT NULL, detail jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
  )`
  await sql`CREATE TABLE IF NOT EXISTS affiliate_refund_reviews (
    refund_id text NOT NULL, commission_id bigint NOT NULL REFERENCES affiliate_commissions(id),
    affiliate_id text NOT NULL REFERENCES affiliates(id), amount numeric(12,2) NOT NULL,
    reason text NOT NULL, status text NOT NULL DEFAULT 'open', created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (refund_id, commission_id)
  )`
  schemaReady = true
}

// Seed the default settings (idempotent — only inserts keys that don't exist yet).
export async function seedAffiliateSettings(): Promise<void> {
  if (!sql) return
  await ensureAffiliateSchema()
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    await sql`INSERT INTO affiliate_settings (key, value) VALUES (${key}, ${JSON.stringify(value)}::jsonb)
              ON CONFLICT (key) DO NOTHING`
  }
}

export async function getAffiliateSettings(): Promise<Record<string, unknown>> {
  if (!sql) return {}
  await ensureAffiliateSchema()
  const rows = await sql`SELECT key, value FROM affiliate_settings`
  return Object.fromEntries((rows as { key: string; value: unknown }[]).map((r) => [r.key, r.value]))
}

export interface NewAffiliate {
  code: string
  email: string
  firstName?: string
  lastName?: string
  phone?: string
  instagram?: string
  tiktok?: string
  audience?: string
  about?: string
  agreedTerms?: boolean
  programVersion?: string
  sourceProgram?: string
  applicationConsent?: unknown
  tier?: string
  customRate?: number | null
  recruiterId?: string | null
  status?: string
}

// Create an affiliate (id generated). Used by the signup/approval flow and the seed/test script.
export async function createAffiliate(a: NewAffiliate): Promise<string> {
  if (!sql) throw new Error('DB not configured')
  await ensureAffiliateSchema()
  const id = 'aff_' + crypto.randomUUID().replace(/-/g, '').slice(0, 20)
  await sql`
    INSERT INTO affiliates (id, code, email, first_name, last_name, phone, instagram, tiktok, audience, about,
                            agreed_terms_at, tier, custom_rate, recruiter_id, status, program_version, application_consent, source_program, approved_at)
    VALUES (${id}, ${a.code.toUpperCase()}, ${a.email.trim().toLowerCase()}, ${a.firstName ?? null}, ${a.lastName ?? null},
            ${a.phone ?? null}, ${a.instagram ?? null}, ${a.tiktok ?? null}, ${a.audience ?? null}, ${a.about ?? null},
            ${a.agreedTerms ? new Date().toISOString() : null}, ${a.tier ?? 'motion'}, ${a.customRate ?? null},
            ${a.recruiterId ?? null}, ${a.status ?? 'pending'}, ${a.programVersion ?? null}, ${a.applicationConsent ? JSON.stringify(a.applicationConsent) : null}::jsonb, ${a.sourceProgram ?? null}, ${a.status === 'approved' ? new Date().toISOString() : null})
  `
  return id
}

// Record a referral-link click (analytics + attribution audit). Best-effort: callers swallow
// errors so a logging failure never blocks the redirect. affiliate_id is null when the code
// doesn't match a known affiliate (still logged so typos/dead links are visible).
export async function recordClick(input: {
  code: string
  affiliateId?: string | null
  landing?: string | null
  referrer?: string | null
  userAgent?: string | null
}): Promise<void> {
  if (!sql) return
  await sql`
    INSERT INTO affiliate_clicks (code, affiliate_id, landing, referrer, user_agent)
    VALUES (${input.code.toUpperCase()}, ${input.affiliateId ?? null}, ${input.landing ?? null},
            ${input.referrer ?? null}, ${input.userAgent ?? null})
  `
}

export async function getAffiliateByCode(code: string) {
  if (!sql) return null
  const rows = await sql`SELECT a.* FROM affiliates a WHERE a.code = ${code.toUpperCase()}
    OR a.id IN (SELECT affiliate_id FROM affiliate_code_aliases WHERE code = ${code.toUpperCase()})
    ORDER BY CASE WHEN a.code = ${code.toUpperCase()} THEN 0 ELSE 1 END LIMIT 1`
  return (rows as Record<string, unknown>[])[0] ?? null
}

export async function getAffiliateByEmail(email: string) {
  if (!sql) return null
  const rows = await sql`SELECT * FROM affiliates WHERE email = ${email.trim().toLowerCase()}`
  return (rows as Record<string, unknown>[])[0] ?? null
}

export async function getAffiliateById(id: string) {
  if (!sql) return null
  const rows = await sql`SELECT * FROM affiliates WHERE id = ${id}`
  return (rows as Record<string, unknown>[])[0] ?? null
}

// Save one program setting (admin panel). The value replaces the whole key.
export async function setAffiliateSetting(key: string, value: unknown): Promise<void> {
  if (!sql) throw new Error('DB not configured')
  await ensureAffiliateSchema()
  await sql`INSERT INTO affiliate_settings (key, value, updated_at) VALUES (${key}, ${JSON.stringify(value)}::jsonb, now())
            ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`
}
