import assert from 'node:assert/strict'
import test, { after, beforeEach } from 'node:test'
import { randomBytes } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'
import { createSupportCodeStore, getLocalSupportCodeStore } from '../lib/support-code-store.ts'
import { createSupportEmailAuth, handleEmailCodeRequest, handleEmailCodeVerify, getEmailSupportSession, EMAIL_SESSION_COOKIE } from '../lib/support-email-auth.ts'
import { createSupportCodeSender, supportEmailConfig } from '../lib/support-email.ts'
import { createEntryLookupHandler } from '../lib/support-entries.ts'
import { createGiveawayReader } from '../lib/viralsweep.ts'
import { createOrderLookupHandler } from '../lib/support-orders.ts'
import { createShopifyOrderReader } from '../lib/support-shopify.ts'

const db = new PGlite()
const store = createSupportCodeStore((sql, params) => db.query(sql, params))
await store.limit('initialize-only', 1, 1, 0)
beforeEach(async () => { await db.exec('TRUNCATE support_email_codes, support_email_limits') })
after(async () => { await db.close() })
const origin = 'https://motion.example.test'
const cookieHeader = response => response.headers.getSetCookie().map(x => x.split(';')[0]).join('; ')
function req(endpoint, value, cookie = '', options = {}) {
  return new Request(`${origin}/api/support/auth/${endpoint}`, { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', Cookie: cookie, ...options.headers }, body: typeof value === 'string' ? value : JSON.stringify(value) })
}
function fixture(sendResult = true) {
  let time = Date.now()
  const sent = []
  const key = randomBytes(32)
  const auth = createSupportEmailAuth({ key, store: async () => store, now: () => time,
    send: async (email, code, id) => { sent.push({ email, code, id }); return sendResult } })
  return { auth, sent, key, advance: ms => { time += ms }, now: () => time }
}
function environment(t, settings) {
  for (const [key, value] of Object.entries(settings)) {
    const previous = process.env[key]
    if (value === null) delete process.env[key]; else process.env[key] = value
    t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous })
  }
}

test('email code becomes an encrypted short session; raw emails and codes never reach stored rows or API output', async () => {
  const f = fixture()
  const requested = await f.auth.requestCode(req('request-code', { email: ' Person@example.test ' }))
  assert.equal(requested.status, 200)
  assert.deepEqual(await requested.clone().json(), { ok: true, expiresIn: 600, resendAfter: 60 })
  assert.equal(f.sent[0].email, 'person@example.test'); assert.match(f.sent[0].code, /^\d{6}$/)
  const challenge = cookieHeader(requested)
  assert.match(requested.headers.get('set-cookie'), /HttpOnly; SameSite=Strict; Max-Age=600; Secure/)
  assert.doesNotMatch(challenge, /person|example/)
  const before = await f.auth.sessionEmail(new Request(`${origin}/api/support/entries`, { headers: { Cookie: challenge } }))
  assert.equal(before, null)
  const verified = await f.auth.verifyCode(req('verify-code', { code: f.sent[0].code, email: 'intruder@example.test' }, challenge))
  assert.equal(verified.status, 200)
  const session = cookieHeader(verified)
  assert.match(session, new RegExp(`${EMAIL_SESSION_COOKIE}=`))
  assert.match(verified.headers.getSetCookie()[0], /Max-Age=900; Secure/)
  assert.equal(await f.auth.sessionEmail(new Request(`${origin}/api/support/entries`, { headers: { Cookie: session } })), 'person@example.test')
  const rows = await db.query('SELECT * FROM support_email_codes')
  assert.doesNotMatch(JSON.stringify(rows.rows), /person|example/)
  assert.notEqual(rows.rows[0].code_hash, f.sent[0].code)
  assert.equal(rows.rows[0].used, true)
  f.advance(900_000)
  assert.equal(await f.auth.sessionEmail(new Request(`${origin}/api/support/entries`, { headers: { Cookie: session } })), null)
})

test('configured HTTPS preview supports VS Code rewritten requests and keeps secure cookies', async t => {
  const preview = 'https://motion-test-3000.use2.devtunnels.ms'
  environment(t, { NODE_ENV: 'development', VERCEL: null, SUPPORT_PREVIEW_ORIGIN: preview })
  const f = fixture()
  const localRequest = (endpoint, value, cookie = '') => new Request(`https://localhost:3000/api/support/auth/${endpoint}`, {
    method: 'POST', headers: { Origin: 'http://localhost:3000', Host: 'localhost:3000', 'X-Forwarded-Host': new URL(preview).host, 'X-Forwarded-Proto': 'https', 'Sec-Fetch-Site': 'same-origin', 'Content-Type': 'application/json', Cookie: cookie }, body: JSON.stringify(value),
  })
  const requested = await f.auth.requestCode(localRequest('request-code', { email: 'person@example.test' }))
  assert.equal(requested.status, 200)
  assert.match(requested.headers.get('set-cookie'), /HttpOnly; SameSite=Strict; Max-Age=600; Secure/)
  const challenge = cookieHeader(requested)
  assert.equal(await f.auth.sessionEmail(localRequest('entries', {}, challenge)), null)
  assert.equal((await f.auth.verifyCode(localRequest('verify-code', { code: f.sent[0].code }))).status, 400)
  const verified = await f.auth.verifyCode(localRequest('verify-code', { code: f.sent[0].code }, challenge))
  assert.equal(verified.status, 200)
  assert.match(verified.headers.getSetCookie()[0], /HttpOnly; SameSite=Strict; Max-Age=900; Secure/)
  assert.equal(await f.auth.sessionEmail(localRequest('entries', {}, cookieHeader(verified))), 'person@example.test')
})

test('a code can be consumed once even with concurrent verification requests', async () => {
  const f = fixture()
  const first = await f.auth.requestCode(req('request-code', { email: 'person@example.test' }))
  const requests = Array.from({ length: 4 }, () => f.auth.verifyCode(req('verify-code', { code: f.sent[0].code }, cookieHeader(first))))
  assert.deepEqual((await Promise.all(requests)).map(x => x.status).sort(), [200, 400, 400, 400])
})

test('five wrong attempts lock a challenge, and a code expires after ten minutes', async () => {
  const f = fixture()
  const first = await f.auth.requestCode(req('request-code', { email: 'person@example.test' }))
  const wrong = f.sent[0].code === '000000' ? '999999' : '000000'
  for (let i = 0; i < 5; i++) assert.equal((await f.auth.verifyCode(req('verify-code', { code: wrong }, cookieHeader(first)))).status, 400)
  assert.equal((await f.auth.verifyCode(req('verify-code', { code: f.sent[0].code }, cookieHeader(first)))).status, 400)
  f.advance(60_001)
  const second = await f.auth.requestCode(req('request-code', { email: 'person@example.test' }))
  f.advance(600_000)
  assert.equal((await f.auth.verifyCode(req('verify-code', { code: f.sent[1].code }, cookieHeader(second)))).status, 400)
})

test('resend cooldown is atomic; a new code invalidates the previous challenge', async () => {
  const f = fixture()
  const requests = await Promise.all([f.auth.requestCode(req('request-code', { email: 'person@example.test' })), f.auth.requestCode(req('request-code', { email: 'PERSON@example.test' }))])
  assert.deepEqual(requests.map(x => x.status).sort(), [200, 429]); assert.equal(f.sent.length, 1)
  const old = requests.find(x => x.status === 200)
  f.advance(60_000)
  const fresh = await f.auth.requestCode(req('request-code', { email: 'person@example.test' }))
  assert.equal(fresh.status, 200)
  assert.equal((await f.auth.verifyCode(req('verify-code', { code: f.sent[0].code }, cookieHeader(old)))).status, 400)
  assert.equal((await f.auth.verifyCode(req('verify-code', { code: f.sent[1].code }, cookieHeader(fresh)))).status, 200)
})

test('database rate limiting persists across service instances and enforces concurrent request limits', async () => {
  const anotherStore = createSupportCodeStore((sql, params) => db.query(sql, params))
  const outcomes = await Promise.all(Array.from({ length: 12 }, (_, i) => (i % 2 ? store : anotherStore).limit('same-client', 4, 60000, 100000)))
  assert.equal(outcomes.filter(Boolean).length, 4)
  assert.equal(await anotherStore.limit('same-client', 4, 60000, 160000), true)
  const f = fixture()
  for (let i = 0; i < 5; i++) { assert.equal((await f.auth.requestCode(req('request-code', { email: 'person@example.test' }))).status, 200); f.advance(60000) }
  const limited = await f.auth.requestCode(req('request-code', { email: 'person@example.test' }))
  assert.equal(limited.status, 429); assert.equal(limited.headers.get('retry-after'), '3600')
})

test('unaccepted delivery cannot create a challenge cookie, usable code, or pretend success', async () => {
  const f = fixture(false)
  const response = await f.auth.requestCode(req('request-code', { email: 'person@example.test' }))
  assert.equal(response.status, 503); assert.equal(response.headers.get('set-cookie'), null)
  const rows = await db.query('SELECT delivered FROM support_email_codes')
  assert.equal(rows.rows[0].delivered, false)
  assert.equal((await f.auth.verifyCode(req('verify-code', { code: f.sent[0].code }))).status, 400)
})

test('malformed/oversized inputs, cross-site requests, and missing origin never send codes', async () => {
  const f = fixture()
  for (const value of [{ email: 'bad' }, { email: 'a@example.test\nBcc: intruder@example.test' }, 'not-json', 'x'.repeat(3000), { email: ['a@example.test'] }]) {
    assert.equal((await f.auth.requestCode(req('request-code', value))).status, 400)
  }
  for (const headers of [{ Origin: 'https://evil.test' }, { Origin: '' }, { 'Sec-Fetch-Site': 'cross-site' }]) {
    assert.equal((await f.auth.requestCode(req('request-code', { email: 'person@example.test' }, '', { headers }))).status, 403)
  }
  assert.equal(f.sent.length, 0)
})

test('codes require the encrypted browser challenge; tampered, duplicate, or wrong-key cookies are rejected', async () => {
  const f = fixture()
  const response = await f.auth.requestCode(req('request-code', { email: 'person@example.test' }))
  const cookie = cookieHeader(response)
  for (const invalid of ['', `${cookie}; ${cookie}`, cookie.replace(/=./, '=x')]) {
    assert.equal((await f.auth.verifyCode(req('verify-code', { code: f.sent[0].code }, invalid))).status, 400)
  }
  assert.equal((await fixture().auth.verifyCode(req('verify-code', { code: f.sent[0].code }, cookie))).status, 400)
  assert.equal((await f.auth.verifyCode(req('verify-code', { code: f.sent[0].code }, cookie))).status, 200)
})

test('complete entry flow queries ViralSweep only after email verification and ignores supplied lookup emails', async () => {
  const f = fixture()
  let reads = 0
  const read = createGiveawayReader({ key: 'fake-key', promotionId: 'test-promotion' }, async url => {
    reads++
    return Response.json({ entries: new URL(url).searchParams.get('page') === '1' ? [{ email: 'person@example.test', entries_total: 20 }, { email: 'other@example.test', entries_total: 80 }] : [] })
  })
  const lookup = createEntryLookupHandler({ sessionEmail: f.auth.sessionEmail, rateLimit: async () => true, lookup: read })
  const entryReq = cookie => new Request(`${origin}/api/support/entries?email=other@example.test`, { headers: { Cookie: cookie } })
  assert.equal((await lookup(entryReq(''))).status, 401)
  const sent = await f.auth.requestCode(req('request-code', { email: 'person@example.test' }))
  assert.equal((await lookup(entryReq(cookieHeader(sent)))).status, 401); assert.equal(reads, 0)
  const verified = await f.auth.verifyCode(req('verify-code', { code: f.sent[0].code }, cookieHeader(sent)))
  const result = await lookup(entryReq(cookieHeader(verified)))
  assert.equal(result.status, 200); assert.equal(result.headers.get('cache-control'), 'no-store, private')
  const payload = await result.json()
  assert.equal(payload.summary.entries, 20); assert.equal(payload.summary.winChancePercent, 20)
  assert.equal(reads, 2)
})

test('verified email loads only its Shopify tracking records and expiration blocks further order reads', async () => {
  const f = fixture()
  let reads = 0
  const money = amount => ({ presentmentMoney: { amount, currencyCode: 'USD' } })
  const lookup = createShopifyOrderReader({ clientId: 'offline-id', clientSecret: 'offline-secret' }, async (url, init) => {
    reads++
    if (url.endsWith('/access_token')) return Response.json({ access_token: 'offline-token', expires_in: 3600, scope: 'read_orders' })
    assert.match(JSON.parse(init.body).variables.query, /email:"person@example.test"/)
    const order = {
      id: 'gid://shopify/Order/1', name: '#TEST-1001', email: 'person@example.test', createdAt: '2026-10-13T12:00:00Z', cancelledAt: null,
      displayFinancialStatus: 'PAID', displayFulfillmentStatus: 'FULFILLED',
      totalPriceSet: money('45.00'), totalReceivedSet: money('45.00'), totalRefundedSet: money('0.00'),
      fulfillments: [{ displayStatus: 'IN_TRANSIT', trackingInfo: [{ company: 'UPS', number: 'TEST-123', url: 'https://www.ups.com/track?tracknum=TEST-123' }] }],
    }
    return Response.json({ data: { orders: { nodes: [order, { ...order, email: 'other@example.test', id: 'private-other-order' }], pageInfo: { hasNextPage: false } } } })
  }, f.now)
  const handler = createOrderLookupHandler({ sessionEmail: f.auth.sessionEmail, rateLimit: async () => true, lookup })
  const request = cookie => new Request(`${origin}/api/support/orders?email=other@example.test`, { headers: { Cookie: cookie } })
  assert.equal((await handler(request(''))).status, 401)
  assert.equal(reads, 0)
  const sent = await f.auth.requestCode(req('request-code', { email: 'person@example.test' }))
  const verified = await f.auth.verifyCode(req('verify-code', { code: f.sent[0].code }, cookieHeader(sent)))
  const response = await handler(request(cookieHeader(verified)))
  assert.equal(response.status, 200)
  const result = await response.json()
  assert.equal(result.accountLabel, 'p•••@example.test')
  assert.equal(result.summary.orders.length, 1)
  assert.equal(result.summary.orders[0].shipments[0].tracking[0].number, 'TEST-123')
  assert.doesNotMatch(JSON.stringify(result), /private-other-order|offline-token|offline-secret/)
  f.advance(900_000)
  const readsBefore = reads
  assert.equal((await handler(request(cookieHeader(verified)))).status, 401)
  assert.equal(reads, readsBefore)
})

test('Resend sender pins endpoint, uses an idempotency key, and accepts only a confirmed provider ID', async t => {
  const network = t.mock.fn(async (url, options) => {
    assert.equal(url, 'https://api.resend.com/emails'); assert.equal(options.method, 'POST')
    assert.equal(options.redirect, 'error'); assert.equal(options.cache, 'no-store')
    assert.equal(options.headers.Authorization, 'Bearer fake-resend-key')
    assert.equal(options.headers['Idempotency-Key'], 'support-code-test-id')
    const data = JSON.parse(options.body)
    assert.equal(data.from, 'MOTION <help@example.test>'); assert.deepEqual(data.to, ['person@example.test'])
    assert.equal(data.reply_to, 'info@motionbrand.com'); assert.match(data.text, /123456/)
    return Response.json({ id: 'fake-delivery-id' })
  })
  const send = createSupportCodeSender({ key: 'fake-resend-key', from: 'MOTION <help@example.test>' }, network)
  assert.equal(await send('person@example.test', '123456', 'test-id'), true)
  assert.equal(await send('person@example.test', 'bad-code', 'test-id'), false)
  assert.equal(network.mock.callCount(), 1)
  for (const provider of [() => Response.json({ message: 'secret' }, { status: 422 }), () => Response.json({}), () => new Response('not-json'), () => new Response('x'.repeat(20000)), () => { throw new Error('secret') }]) {
    assert.equal(await createSupportCodeSender({ key: 'fake', from: 'help@example.test' }, async () => provider())('person@example.test', '123456', 'test-id'), false)
  }
})

test('email sending has an eight-second timeout', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const send = createSupportCodeSender({ key: 'fake', from: 'help@example.test' }, async (_url, options) => new Promise((_resolve, reject) => options.signal.addEventListener('abort', () => reject(new Error('private')))))
  const pending = send('person@example.test', '123456', 'test-id')
  t.mock.timers.tick(8000)
  assert.equal(await pending, false)
})

test('missing email setup or production database fails closed without database/network access', async t => {
  environment(t, { NODE_ENV: 'development', DATABASE_URL: null, RESEND_API_KEY: null, SUPPORT_EMAIL_FROM: null, SUPPORT_SESSION_SECRET: randomBytes(32).toString('hex') })
  const network = t.mock.method(globalThis, 'fetch', () => assert.fail('Unexpected live request'))
  assert.equal(supportEmailConfig(), null)
  assert.equal((await handleEmailCodeRequest(req('request-code', { email: 'person@example.test' }))).status, 503)
  assert.equal((await handleEmailCodeVerify(req('verify-code', { code: '123456' }))).status, 503)
  process.env.NODE_ENV = 'production'; process.env.RESEND_API_KEY = 'fake'; process.env.SUPPORT_EMAIL_FROM = 'help@example.test'
  assert.throws(() => getLocalSupportCodeStore(), /Shared support verification store/)
  assert.equal(await getEmailSupportSession(new Request(`${origin}/api/support/entries`)), null)
  assert.equal((await handleEmailCodeRequest(req('request-code', { email: 'person@example.test' }))).status, 503)
  assert.equal(network.mock.callCount(), 0)
})
