import { createHmac } from 'node:crypto'
import { NextResponse } from 'next/server'
import { getEntrant, dbReady, sql } from '@/lib/giveaway-db'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function reply(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
}

// Never reveal an entrant's records to someone who merely knows their email.
export async function GET() {
  return NextResponse.json({ ok: false, error: 'Request a private entry summary by email.' }, {
    status: 405, headers: { Allow: 'POST', 'Cache-Control': 'no-store' },
  })
}

export async function POST(req: Request) {
  const origin = req.headers.get('origin')
  if (origin && origin !== new URL(req.url).origin) {
    return reply({ ok: false, error: 'Please request your summary from the MOTION website.' }, 403)
  }
  let email: string
  try {
    const body = await req.text()
    if (body.length > 1000) return reply({ ok: false, error: 'Request too large.' }, 413)
    const input = JSON.parse(body)
    email = typeof input?.email === 'string' ? input.email.trim().toLowerCase() : ''
  } catch {
    return reply({ ok: false, error: 'Enter a valid email address.' }, 400)
  }
  if (email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return reply({ ok: false, error: 'Enter a valid email address.' }, 400)
  }
  const key = process.env.RESEND_API_KEY
  const from = process.env.GIVEAWAY_EMAIL_FROM
  const unavailable = { ok: false, error: 'Entry summaries are temporarily unavailable. Contact info@motionbrand.com and our team can help check your entries.' }
  if (!dbReady() || !sql || !key || !from) return reply(unavailable, 503)

  try {
    // Shared, atomic limits survive serverless restarts. Store only keyed hashes.
    await sql`CREATE TABLE IF NOT EXISTS entry_summary_limits (
      bucket text PRIMARY KEY, hits integer NOT NULL, expires_at timestamptz NOT NULL
    )`
    const window = Math.floor(Date.now() / 900000)
    const ip = process.env.VERCEL
      ? req.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
      : 'local'
    for (const [kind, value, limit] of [['ip', ip, 20], ['email', email, 3]] as const) {
      const bucket = createHmac('sha256', key).update(`${kind}:${value}:${window}`).digest('hex')
      const rows = await sql`
        INSERT INTO entry_summary_limits (bucket, hits, expires_at)
        VALUES (${bucket}, 1, now() + interval '30 minutes')
        ON CONFLICT (bucket) DO UPDATE SET hits = entry_summary_limits.hits + 1
        RETURNING hits
      `
      if (Number(rows[0].hits) > limit) return reply({ ok: false, error: 'Please wait 15 minutes before requesting another summary.' }, 429)
    }
    await sql`DELETE FROM entry_summary_limits WHERE expires_at < now()`
    const entrant = await getEntrant(email)
    const summary = entrant
      ? `Your currently recorded purchase entries: ${entrant.entries.toLocaleString('en-US')}.\n\nThis total reflects processed eligible orders in the MOTION purchase ledger. Recent orders or mail-in entries may not appear here. Final eligibility and entry verification are subject to the Official Rules.`
      : 'We could not find recorded purchase entries for this email yet. If you recently ordered, used another checkout email, or entered by mail, contact our team so we can help. This does not determine your final eligibility.'
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from, to: [email], reply_to: 'info@motionbrand.com',
        subject: 'Your MOTION Lamborghini Urus entry summary',
        text: `MOTION: Lamborghini Urus giveaway\n\n${summary}\n\nQuestions or missing entries? Reply to this email with your order number.\n\nIf you did not request this summary, you can ignore this email.`,
      }),
      signal: AbortSignal.timeout(10000),
    })
    if (!response.ok) return reply(unavailable, 503)
    return reply({ ok: true })
  } catch {
    // Do not log customer addresses, records, credentials, or provider responses.
    return reply(unavailable, 503)
  }
}
