// ── MOTION Partner HQ — admins, managers, sessions, audit trail (Phase 8) ──
// Two roles. ADMIN: everything. MANAGER: sees and approves only their own network (the affiliate
// they are tied to plus everyone beneath it) — no rates, settings, payouts, content or access.
// The root admins come from AFFILIATE_ADMIN_EMAILS and can never be locked out or demoted.
// Pure DB logic (cookie glue is lib/hq-session.ts) so it stays testable.

import { randomBytes } from 'node:crypto'
import { sql, ensureAffiliateSchema } from './affiliate-db'
import { createLoginCode, consumeLoginCode, sha256, SESSION_DAYS } from './affiliate-auth'

export type HqRole = 'admin' | 'manager'
export interface HqAdmin {
  email: string
  role: HqRole
  scopeAffiliateId: string | null // managers only: the top of their network
  name: string | null
  root: boolean
}

const norm = (e: string) => e.trim().toLowerCase()
export const ROOT_ADMINS = new Set(
  (process.env.AFFILIATE_ADMIN_EMAILS || '').split(',').map(norm).filter(Boolean),
)

export async function getAdmin(rawEmail: string): Promise<HqAdmin | null> {
  const email = norm(rawEmail)
  if (ROOT_ADMINS.has(email)) return { email, role: 'admin', scopeAffiliateId: null, name: null, root: true }
  if (!sql) return null
  await ensureAffiliateSchema()
  const rows = (await sql`SELECT * FROM affiliate_admins WHERE email = ${email}`) as Record<string, unknown>[]
  const r = rows[0]
  if (!r) return null
  return {
    email,
    role: r.role === 'admin' ? 'admin' : 'manager',
    scopeAffiliateId: (r.scope_affiliate_id as string | null) ?? null,
    name: (r.name as string | null) ?? null,
    root: false,
  }
}

export async function listAdmins(): Promise<HqAdmin[]> {
  const roots: HqAdmin[] = [...ROOT_ADMINS].map((email) => ({ email, role: 'admin', scopeAffiliateId: null, name: null, root: true }))
  if (!sql) return roots
  await ensureAffiliateSchema()
  const rows = (await sql`SELECT * FROM affiliate_admins ORDER BY created_at`) as Record<string, unknown>[]
  return [
    ...roots,
    ...rows.filter((r) => !ROOT_ADMINS.has(r.email as string)).map((r) => ({
      email: r.email as string,
      role: (r.role === 'admin' ? 'admin' : 'manager') as HqRole,
      scopeAffiliateId: (r.scope_affiliate_id as string | null) ?? null,
      name: (r.name as string | null) ?? null,
      root: false,
    })),
  ]
}

export async function saveAdmin(a: { email: string; role: HqRole; scopeAffiliateId?: string | null; name?: string | null }): Promise<void> {
  if (!sql) throw new Error('DB not configured')
  await ensureAffiliateSchema()
  const email = norm(a.email)
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Enter a valid email address.')
  if (ROOT_ADMINS.has(email)) throw new Error('That address is already a permanent admin.')
  if (a.role === 'manager' && !a.scopeAffiliateId) throw new Error('Pick the partner whose network this manager looks after.')
  const scope = a.role === 'manager' ? a.scopeAffiliateId ?? null : null
  await sql`
    INSERT INTO affiliate_admins (email, role, scope_affiliate_id, name) VALUES (${email}, ${a.role}, ${scope}, ${a.name?.trim() || null})
    ON CONFLICT (email) DO UPDATE SET role = EXCLUDED.role, scope_affiliate_id = EXCLUDED.scope_affiliate_id, name = EXCLUDED.name
  `
}

export async function removeAdmin(rawEmail: string): Promise<void> {
  if (!sql) throw new Error('DB not configured')
  const email = norm(rawEmail)
  if (ROOT_ADMINS.has(email)) throw new Error('Permanent admins cannot be removed here.')
  await sql`DELETE FROM affiliate_admins WHERE email = ${email}`
  await sql`DELETE FROM affiliate_admin_sessions WHERE email = ${email}`
}

// ── login (same one-time email code as partners) ──
export async function issueAdminLoginCode(rawEmail: string): Promise<{ status: 'sent'; code: string } | { status: 'unknown' | 'throttled' }> {
  const admin = await getAdmin(rawEmail)
  if (!admin) return { status: 'unknown' }
  const code = await createLoginCode(admin.email)
  return code ? { status: 'sent', code } : { status: 'throttled' }
}

export async function verifyAdminLoginCode(rawEmail: string, code: string): Promise<string | null> {
  if (!sql) throw new Error('DB not configured')
  const admin = await getAdmin(rawEmail)
  if (!admin) return null
  if (!(await consumeLoginCode(admin.email, code))) return null
  const token = randomBytes(32).toString('base64url')
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000).toISOString()
  await sql`INSERT INTO affiliate_admin_sessions (token_hash, email, expires_at) VALUES (${sha256(token)}, ${admin.email}, ${expires})`
  return token
}

// Role is re-read on every request, so demoting or removing someone takes effect immediately.
export async function getAdminBySessionToken(token: string | undefined | null): Promise<HqAdmin | null> {
  if (!sql || !token) return null
  await ensureAffiliateSchema()
  const rows = (await sql`SELECT email FROM affiliate_admin_sessions WHERE token_hash = ${sha256(token)} AND expires_at > now()`) as { email: string }[]
  return rows[0] ? getAdmin(rows[0].email) : null
}

export async function destroyAdminSession(token: string | undefined | null): Promise<void> {
  if (!sql || !token) return
  await sql`DELETE FROM affiliate_admin_sessions WHERE token_hash = ${sha256(token)}`
}

// ── scope ──
// The affiliate ids a manager may see: their network root and everyone recruited beneath it.
// null = no restriction (admins).
export async function scopeIds(admin: HqAdmin): Promise<string[] | null> {
  if (admin.role === 'admin') return null
  if (!sql || !admin.scopeAffiliateId) return []
  const rows = (await sql`
    WITH RECURSIVE net AS (
      SELECT id FROM affiliates WHERE id = ${admin.scopeAffiliateId}
      UNION
      SELECT a.id FROM affiliates a JOIN net ON a.recruiter_id = net.id
    ) SELECT id FROM net
  `) as { id: string }[]
  return rows.map((r) => r.id)
}

export const inScope = (scope: string[] | null, affiliateId: string | null | undefined) =>
  scope === null || (!!affiliateId && scope.includes(affiliateId))

// ── audit trail ──
export async function audit(actor: string, action: string, target?: string | null, detail?: unknown): Promise<void> {
  if (!sql) return
  try {
    await sql`INSERT INTO affiliate_audit_log (actor, action, target, detail) VALUES (${actor}, ${action}, ${target ?? null}, ${detail === undefined ? null : JSON.stringify(detail)}::jsonb)`
  } catch {
    /* never block the action on a logging failure */
  }
}

export async function listAudit(limit = 200) {
  if (!sql) return []
  await ensureAffiliateSchema()
  return (await sql`SELECT id, actor, action, target, detail, created_at FROM affiliate_audit_log ORDER BY created_at DESC, id DESC LIMIT ${limit}`) as Record<string, unknown>[]
}
