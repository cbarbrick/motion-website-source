import 'server-only'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import { neon } from '@neondatabase/serverless'
import { createHttpSupportCodeStore, supportHttpStoreConfig } from '@/lib/support-http-store'

type Query = (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>
export type CodeReservation = { emailHash: string; id: string; codeHash: string; expires: number; now: number }

// All state-changing decisions are single SQL statements. Only HMAC digests,
// random challenge IDs, counters, and timestamps are persisted, never codes or emails.
export function createSupportCodeStore(query: Query) {
  let initialized: Promise<void> | undefined
  let cleanedAt = 0
  async function ready(now: number) {
    initialized ??= (async () => {
      await query(`CREATE TABLE IF NOT EXISTS support_email_codes (
        email_hash TEXT PRIMARY KEY, id TEXT NOT NULL, code_hash TEXT NOT NULL,
        expires BIGINT NOT NULL, requested BIGINT NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0, delivered BOOLEAN NOT NULL DEFAULT FALSE,
        used BOOLEAN NOT NULL DEFAULT FALSE
      )`)
      await query(`CREATE TABLE IF NOT EXISTS support_email_limits (
        key_hash TEXT PRIMARY KEY, hits INTEGER NOT NULL, reset_at BIGINT NOT NULL
      )`)
    })().catch(error => { initialized = undefined; throw error })
    await initialized
    if (now - cleanedAt > 60_000) {
      cleanedAt = now
      await query('DELETE FROM support_email_codes WHERE expires < $1', [now - 60_000])
      await query('DELETE FROM support_email_limits WHERE reset_at < $1', [now - 60_000])
    }
  }
  return {
    async limit(keyHash: string, maximum: number, windowMs: number, now: number) {
      await ready(now)
      const result = await query(`INSERT INTO support_email_limits (key_hash, hits, reset_at) VALUES ($1, 1, $2)
        ON CONFLICT (key_hash) DO UPDATE SET
          hits = CASE WHEN support_email_limits.reset_at <= $3 THEN 1 ELSE support_email_limits.hits + 1 END,
          reset_at = CASE WHEN support_email_limits.reset_at <= $3 THEN $2 ELSE support_email_limits.reset_at END
        WHERE support_email_limits.reset_at <= $3 OR support_email_limits.hits < $4 RETURNING key_hash`,
      [keyHash, now + windowMs, now, maximum])
      return result.rows.length === 1
    },
    async reserve(input: CodeReservation) {
      await ready(input.now)
      const result = await query(`INSERT INTO support_email_codes (email_hash,id,code_hash,expires,requested) VALUES ($1,$2,$3,$4,$5)
        ON CONFLICT (email_hash) DO UPDATE SET id=$2,code_hash=$3,expires=$4,requested=$5,attempts=0,delivered=FALSE,used=FALSE
        WHERE support_email_codes.requested <= $6 RETURNING id`,
      [input.emailHash, input.id, input.codeHash, input.expires, input.now, input.now - 60_000])
      return result.rows.length === 1
    },
    async markDelivered(emailHash: string, id: string) {
      await query('UPDATE support_email_codes SET delivered=TRUE WHERE email_hash=$1 AND id=$2', [emailHash, id])
    },
    async consume(emailHash: string, id: string, codeHash: string, now: number) {
      await ready(now)
      const result = await query(`UPDATE support_email_codes SET attempts=attempts+1, used=(code_hash=$3)
        WHERE email_hash=$1 AND id=$2 AND expires>$4 AND delivered=TRUE AND used=FALSE AND attempts<5
        RETURNING used`, [emailHash, id, codeHash, now])
      return result.rows[0]?.used === true
    },
  }
}

export type SupportCodeStore = ReturnType<typeof createSupportCodeStore>
const localState = globalThis as typeof globalThis & { motionSupportCodeStore?: Promise<SupportCodeStore> }

// Local development always uses an isolated on-disk database. Deployed instances
// use the shared Postgres adapter below; never fall back to an ephemeral file.
export function getLocalSupportCodeStore(): Promise<SupportCodeStore> {
  if (process.env.NODE_ENV !== 'development' || process.env.VERCEL) throw new Error('Shared support verification store required')
  localState.motionSupportCodeStore ??= (async () => {
    const directory = path.join(process.cwd(), '.support-local')
    await mkdir(directory, { recursive: true, mode: 0o700 })
    const { PGlite } = await import('@electric-sql/pglite')
    const db = new PGlite(path.join(directory, 'email-codes'))
    await db.waitReady
    return createSupportCodeStore(async (sql, params) => {
      const result = await db.query<Record<string, unknown>>(sql, params)
      return { rows: result.rows }
    })
  })().catch(error => { localState.motionSupportCodeStore = undefined; throw error })
  return localState.motionSupportCodeStore
}

export function supportCodeStoreConfigured() {
  return (process.env.NODE_ENV === 'development' && !process.env.VERCEL)
    || Boolean(supportHttpStoreConfig() || process.env.DATABASE_URL?.trim())
}

let sharedStore: SupportCodeStore | undefined
let sharedUrl: string | undefined
export async function getSupportCodeStore(): Promise<SupportCodeStore> {
  if (process.env.NODE_ENV === 'development' && !process.env.VERCEL) return getLocalSupportCodeStore()
  const http = supportHttpStoreConfig()
  if (http) return createHttpSupportCodeStore(http)
  const url = process.env.DATABASE_URL?.trim()
  if (!url) throw new Error('Shared support verification store required')
  if (!sharedStore || sharedUrl !== url) {
    const sql = neon(url)
    sharedStore = createSupportCodeStore(async (statement, params) => ({
      rows: await sql.query(statement, params, { fetchOptions: { signal: AbortSignal.timeout(8_000) } }),
    }))
    sharedUrl = url
  }
  return sharedStore
}
