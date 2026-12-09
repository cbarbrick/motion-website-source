// ── MOTION Affiliate auth (Phase 6) — email one-time-code login + portal sessions ──
// No passwords. A partner enters their email, we email a 6-digit code (10 min, 5 attempts), and a
// correct code opens a 30-day session. Only HASHES of the code and the session token are stored.
// Pure DB logic — the cookie glue lives in lib/affiliate-session.ts so this stays testable.

import { createHash, randomBytes, randomInt } from 'node:crypto'
import { sql, ensureAffiliateSchema, getAffiliateByEmail } from './affiliate-db'
import { activateStandardAfterLogin } from './standard-affiliate'

export const LOGIN_CODE_MINUTES = 10
export const LOGIN_MAX_ATTEMPTS = 5
export const LOGIN_MAX_CODES_PER_WINDOW = 5 // per email, per 15 minutes
export const SESSION_DAYS = 30

// Statuses that may sign in. Pending applicants can log in to see their application status.
const CAN_LOGIN = new Set(['pending', 'approved', 'paused'])
const canLogin = (a: Record<string, unknown>) => CAN_LOGIN.has(String(a.status)) || (a.program_version === 'athlete_15_v1' && a.status === 'rejected')

export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex')
const normEmail = (e: string) => e.trim().toLowerCase()
const codeHash = (email: string, code: string) => sha256(`${normEmail(email)}:${code}`)

export type IssueResult =
  | { status: 'sent'; code: string; affiliate: Record<string, unknown> }
  | { status: 'unknown' } // no such partner (caller must NOT reveal this)
  | { status: 'throttled' }

// Create a login code for a partner's email. Any earlier unused code is retired, so only the
// newest code works.
export async function issueLoginCode(rawEmail: string): Promise<IssueResult> {
  if (!sql) throw new Error('DB not configured')
  await ensureAffiliateSchema()
  const email = normEmail(rawEmail)

  const affiliate = await getAffiliateByEmail(email)
  if (!affiliate || !canLogin(affiliate)) return { status: 'unknown' }

  const code = await createLoginCode(email)
  if (!code) return { status: 'throttled' }
  return { status: 'sent', code, affiliate }
}

// Mint a one-time code for an email (null when that email has asked for too many). Shared by the
// partner login and the admin-panel login. Any earlier unused code for the email is retired.
export async function createLoginCode(rawEmail: string): Promise<string | null> {
  if (!sql) throw new Error('DB not configured')
  await ensureAffiliateSchema()
  const email = normEmail(rawEmail)
  const recent = (await sql`
    SELECT count(*)::int AS n FROM affiliate_login_codes
    WHERE email = ${email} AND created_at > now() - interval '15 minutes'
  `) as { n: number }[]
  if ((recent[0]?.n ?? 0) >= LOGIN_MAX_CODES_PER_WINDOW) return null

  const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
  const expires = new Date(Date.now() + LOGIN_CODE_MINUTES * 60_000).toISOString()
  await sql`UPDATE affiliate_login_codes SET used_at = now() WHERE email = ${email} AND used_at IS NULL`
  await sql`INSERT INTO affiliate_login_codes (email, code_hash, expires_at) VALUES (${email}, ${codeHash(email, code)}, ${expires})`
  return code
}

// Check a code. On success the code is consumed and a session is opened; returns the raw session
// token (goes in the cookie) or null. Wrong guesses count against the code's attempt limit.
export async function verifyLoginCode(rawEmail: string, rawCode: string): Promise<string | null> {
  const email = normEmail(rawEmail)
  if (!(await consumeLoginCode(email, rawCode))) return null
  const affiliate = await getAffiliateByEmail(email)
  if (!affiliate || !canLogin(affiliate)) return null
  await activateStandardAfterLogin(affiliate.id as string)
  return createSession(affiliate.id as string)
}

// True when `rawCode` is the live code for the email; the code is then used up. Wrong guesses
// count against its attempt limit.
export async function consumeLoginCode(rawEmail: string, rawCode: string): Promise<boolean> {
  if (!sql) throw new Error('DB not configured')
  await ensureAffiliateSchema()
  const email = normEmail(rawEmail)
  const code = rawCode.trim()
  if (!/^\d{6}$/.test(code)) return false
  const hash = codeHash(email, code)
  // The conditional UPDATE consumes the code and counts guesses under one row lock.
  // Concurrent requests must not both open sessions using the same one-time code.
  const rows = await sql`UPDATE affiliate_login_codes
    SET attempts = attempts + 1,
        used_at = CASE WHEN code_hash = ${hash} THEN now() ELSE used_at END
    WHERE id = (
      SELECT id FROM affiliate_login_codes WHERE email = ${email} AND used_at IS NULL AND expires_at > now()
      ORDER BY created_at DESC, id DESC LIMIT 1
    ) AND used_at IS NULL AND expires_at > now() AND attempts < ${LOGIN_MAX_ATTEMPTS}
    RETURNING code_hash = ${hash} AS accepted`
  return rows[0]?.accepted === true
}

export async function createSession(affiliateId: string): Promise<string> {
  if (!sql) throw new Error('DB not configured')
  await ensureAffiliateSchema()
  const token = randomBytes(32).toString('base64url')
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000).toISOString()
  await sql`INSERT INTO affiliate_sessions (token_hash, affiliate_id, expires_at) VALUES (${sha256(token)}, ${affiliateId}, ${expires})`
  return token
}

// Resolve a session token to its partner row (null when missing, expired, or no longer allowed in).
export async function getAffiliateBySessionToken(token: string | undefined | null) {
  if (!sql || !token) return null
  await ensureAffiliateSchema()
  const rows = (await sql`
    SELECT a.* FROM affiliate_sessions s JOIN affiliates a ON a.id = s.affiliate_id
    WHERE s.token_hash = ${sha256(token)} AND s.expires_at > now()
  `) as Record<string, unknown>[]
  const a = rows[0]
  if (!a || !canLogin(a)) return null
  return a
}

export async function destroySession(token: string | undefined | null): Promise<void> {
  if (!sql || !token) return
  await sql`DELETE FROM affiliate_sessions WHERE token_hash = ${sha256(token)}`
}
