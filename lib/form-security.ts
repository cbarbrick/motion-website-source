import 'server-only'
import { createHmac } from 'node:crypto'
import { neon } from '@neondatabase/serverless'

export class FormError extends Error {
  constructor(message: string, public status = 400) { super(message) }
}
export const validEmail = (value: unknown): value is string => typeof value === 'string' && value.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)
export async function readForm(req: Request, maxBytes = 8192): Promise<Record<string, unknown>> {
  const target = new URL(req.url)
  let sameOrigin = req.headers.get('origin') === target.origin
  // Next's local server normalizes Request.url to localhost even when opened at 127.0.0.1.
  // Only accept this exact loopback alias with browser same-origin metadata in development.
  if (!sameOrigin && process.env.NODE_ENV !== 'production') {
    try {
      const origin = new URL(req.headers.get('origin') || '')
      const loopback = new Set(['localhost', '127.0.0.1', '[::1]'])
      sameOrigin = loopback.has(target.hostname) && loopback.has(origin.hostname)
        && origin.protocol === target.protocol && origin.port === target.port
        && req.headers.get('host') === origin.host && req.headers.get('sec-fetch-site') === 'same-origin'
    } catch { /* malformed or absent origin stays rejected */ }
  }
  if (!sameOrigin || req.headers.get('sec-fetch-site') === 'cross-site') throw new FormError('Please submit this form from the MOTION website.', 403)
  if (!req.headers.get('content-type')?.startsWith('application/json')) throw new FormError('Expected a JSON request.', 415)
  if (Number(req.headers.get('content-length')) > maxBytes) throw new FormError('Request too large.', 413)
  const reader = req.body?.getReader()
  if (!reader) throw new FormError('Please complete the form.')
  let bytes = 0, text = ''
  const decoder = new TextDecoder()
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    bytes += value.length
    if (bytes > maxBytes) { await reader.cancel(); throw new FormError('Request too large.', 413) }
    text += decoder.decode(value, { stream: true })
  }
  text += decoder.decode()
  try {
    const parsed = JSON.parse(text)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error()
    return parsed
  } catch { throw new FormError('Please complete the form and try again.') }
}

const databaseUrl = process.env.AFFILIATE_DATABASE_URL || process.env.DATABASE_URL
const sql = databaseUrl ? neon(databaseUrl) : null
const localLimits = new Map<string, { hits: number; expires: number }>()
let schema: Promise<unknown> | undefined
export async function limitForm(req: Request, email: string, scope: string) {
  const secret = process.env.FORM_RATE_LIMIT_SECRET || process.env.KLAVIYO_PRIVATE_API_KEY || process.env.RESEND_API_KEY || databaseUrl
  if ((!sql || !secret) && process.env.NODE_ENV === 'production') throw new FormError('This form is temporarily unavailable. Please email info@motionbrand.com.', 503)
  const now = Date.now(), period = 900000
  const ip = process.env.VERCEL ? req.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim() || 'unknown' : 'local'
  try {
    if (sql) {
      schema ??= sql`CREATE TABLE IF NOT EXISTS public_form_limits (bucket text PRIMARY KEY, hits integer NOT NULL, expires_at timestamptz NOT NULL)`
      await schema
    }
    for (const [kind, value, limit] of [['ip', ip, 20], ['email', email.toLowerCase(), 3]] as const) {
      const bucket = createHmac('sha256', secret || 'local-development-only').update(`${scope}:${kind}:${value}:${Math.floor(now / period)}`).digest('hex')
      let hits: number
      if (sql) {
        const rows = await sql`INSERT INTO public_form_limits (bucket, hits, expires_at) VALUES (${bucket}, 1, now() + interval '30 minutes') ON CONFLICT (bucket) DO UPDATE SET hits = public_form_limits.hits + 1 RETURNING hits`
        hits = Number(rows[0].hits)
      } else {
        for (const [key, entry] of localLimits) if (entry.expires < now) localLimits.delete(key)
        hits = (localLimits.get(bucket)?.hits || 0) + 1
        localLimits.set(bucket, { hits, expires: now + period })
      }
      if (hits > limit) throw new FormError('Too many requests. Please try again in 15 minutes.', 429)
    }
    if (sql) await sql`DELETE FROM public_form_limits WHERE expires_at < now()`
  } catch (error) {
    if (error instanceof FormError) throw error
    schema = undefined
    throw new FormError('This form is temporarily unavailable. Please try again later.', 503)
  }
}
export function formResponse(error: unknown) {
  const status = error instanceof FormError ? error.status : 503
  return Response.json({ ok: false, error: error instanceof FormError ? error.message : 'Unable to send right now. Please try again later.' }, { status, headers: { 'Cache-Control': 'no-store', ...(status === 429 ? { 'Retry-After': '900' } : {}) } })
}
