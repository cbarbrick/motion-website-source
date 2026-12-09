import assert from 'node:assert/strict'
import test from 'node:test'
import { randomBytes } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'
import { handleEmailCodeRequest, handleEmailCodeVerify, getEmailSupportSession } from '../lib/support-email-auth.ts'
import { consumeSupportRateLimit } from '../lib/support-rate-limit.ts'
import { getSupportCodeStore } from '../lib/support-code-store.ts'

const origin = 'https://motion.example.test'
const cookies = response => response.headers.getSetCookie().map(x => x.split(';')[0]).join('; ')
const request = (action, body, cookie = '') => new Request(`${origin}/api/support/auth/${action}`, {
  method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', Cookie: cookie }, body: JSON.stringify(body),
})

test('production email verification uses shared SQL, delivers before verification, and throttles lookups', { timeout: 20_000 }, async t => {
  const settings = { NODE_ENV: 'production', VERCEL: '1', DATABASE_URL: 'postgresql://test:test@support-test.neon.tech/test',
    SUPPORT_SESSION_SECRET: randomBytes(32).toString('hex'), RESEND_API_KEY: 'test-only', SUPPORT_EMAIL_FROM: 'help@example.test' }
  for (const [key, value] of Object.entries(settings)) {
    const previous = process.env[key]
    process.env[key] = value
    t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous })
  }
  const db = new PGlite()
  await db.waitReady
  t.after(() => db.close())
  let deliveredCode, queries = 0
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const body = JSON.parse(options.body)
    if (String(url) === 'https://api.resend.com/emails') {
      assert.deepEqual(body.to, ['customer@example.test'])
      deliveredCode = body.text.match(/\b\d{6}\b/)[0]
      return Response.json({ id: 'test-delivery' })
    }
    assert.equal(new URL(url).hostname, 'api.neon.tech')
    assert.ok(options.signal)
    queries++
    const result = await db.query(body.query, body.params)
    // Exercise the actual Neon HTTP adapter against isolated Postgres SQL.
    return Response.json({ command: 'TEST', rowCount: result.rows.length, fields: result.fields,
      rows: result.rows.map(row => result.fields.map(field => {
        const value = row[field.name]
        return value == null ? null : typeof value === 'boolean' ? (value ? 't' : 'f') : String(value)
      })) })
  })
  assert.equal(await (await getSupportCodeStore()).limit('adapter-check', 1, 60_000, Date.now()), true)
  const sent = await handleEmailCodeRequest(request('request-code', { email: 'customer@example.test' }))
  assert.equal(sent.status, 200)
  assert.match(sent.headers.get('set-cookie'), /Secure/)
  assert.ok(queries > 0)
  const verified = await handleEmailCodeVerify(request('verify-code', { code: deliveredCode }, cookies(sent)))
  assert.equal(verified.status, 200)
  assert.equal(await getEmailSupportSession(new Request(`${origin}/api/support/orders`, { headers: { Cookie: cookies(verified) } })), 'customer@example.test')
  assert.equal((await handleEmailCodeVerify(request('verify-code', { code: deliveredCode }, cookies(sent)))).status, 400)
  const outcomes = await Promise.all(Array.from({ length: 8 }, () => consumeSupportRateLimit('customer@example.test', 3, 60)))
  assert.equal(outcomes.filter(Boolean).length, 3)
  const saved = await db.query('SELECT key_hash FROM support_email_limits')
  assert.doesNotMatch(JSON.stringify(saved.rows), /customer|example/)
  delete process.env.DATABASE_URL
  await assert.rejects(getSupportCodeStore(), /Shared support verification store required/)
  assert.equal(await consumeSupportRateLimit('another-customer', 3, 60), false)
  assert.equal((await handleEmailCodeRequest(request('request-code', { email: 'customer@example.test' }))).status, 503)
})
