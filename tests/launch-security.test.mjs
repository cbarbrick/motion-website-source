import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

const require = createRequire(import.meta.url)
function load(file, mocks = {}, env = {}, globals = {}) {
  const exports = {}
  const source = ts.transpileModule(readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  runInNewContext(source, {
    exports, Request, Response, URL, TextDecoder, AbortSignal, process: { env },
    require: name => name === 'server-only' ? {} : name in mocks ? mocks[name] : require(name),
    ...globals,
  })
  return exports
}
const forms = (env = {}, sql) => load('lib/form-security.ts', { '@neondatabase/serverless': { neon: () => sql } }, env)
const req = (body, headers = {}) => new Request('https://motionpouches.com/api/test', {
  method: 'POST', headers: { origin: 'https://motionpouches.com', 'content-type': 'application/json', ...headers }, body: JSON.stringify(body),
})

test('consent rejects malformed, expired, future and wrong-version preferences', () => {
  const p = load('lib/privacy.ts')
  const valid = { version: 1, analytics: true, marketing: false, updated: Date.now() - 1000 }
  assert.equal(p.parsePrivacy(JSON.stringify(valid)).analytics, true)
  for (const value of [null, [], {}, { ...valid, version: 2 }, { ...valid, marketing: 'true' }, { ...valid, updated: Date.now() + 10000 }, { ...valid, updated: 1 }]) assert.equal(p.parsePrivacy(JSON.stringify(value)), null)
  assert.equal(p.parsePrivacy('broken'), null)
  assert.equal(p.hasConsent('analytics'), false)
})

test('Global Privacy Control overrides marketing consent but not analytics choice', () => {
  const saved = encodeURIComponent(JSON.stringify({ version: 1, analytics: true, marketing: true, updated: Date.now() - 1000 }))
  const p = load('lib/privacy.ts', {}, {}, { navigator: { globalPrivacyControl: true }, document: { cookie: `motion_privacy_v1=${saved}` }, window: new EventTarget(), Event })
  p.setPrivacyRegion('opt-in')
  assert.equal(p.hasConsent('marketing'), false)
  assert.equal(p.hasConsent('analytics'), true)
  for (const route of ['/partners', '/partners-hq/access', '/giveaway-hq', '/account', '/entries']) assert.equal(p.privatePath(route), true)
  assert.equal(p.privatePath('/shop'), false)
})

test('forms reject cross-origin, wrong media types, invalid objects and oversized streamed bodies', async () => {
  const f = forms()
  assert.equal((await f.readForm(req({ email: 'a@example.invalid' }))).email, 'a@example.invalid')
  for (const [r, status] of [[req({}, { origin: 'https://attacker.invalid' }), 403], [req({}, { 'sec-fetch-site': 'cross-site' }), 403], [req({}, { 'content-type': 'text/plain' }), 415], [req([]), 400], [req(null), 400], [req({ text: 'a'.repeat(9000) }), 413]]) {
    await assert.rejects(f.readForm(r), e => e.status === status)
  }
})

test('rate limiting works across calls; production fails closed without shared storage', async () => {
  const f = forms()
  for (let i = 0; i < 3; i++) await f.limitForm(req({}), 'a@example.invalid', 'contact')
  await assert.rejects(f.limitForm(req({}), 'a@example.invalid', 'contact'), e => e.status === 429)
  await assert.rejects(forms({ NODE_ENV: 'production' }).limitForm(req({}), 'a@example.invalid', 'contact'), e => e.status === 503)
  const queries = []
  const shared = forms({ NODE_ENV: 'production', DATABASE_URL: 'test', FORM_RATE_LIMIT_SECRET: 'test-only' }, async (strings, ...values) => { queries.push(values); return [{ hits: 4 }] })
  await assert.rejects(shared.limitForm(req({}), 'a@example.invalid', 'contact'), e => e.status === 429)
  assert.equal(JSON.stringify(queries).includes('a@example.invalid'), false)
})

test('email subscription needs explicit consent, ignores client list IDs and never fakes provider success', async () => {
  const calls = []
  let success = true
  const route = load('app/api/giveaway/subscribe/route.ts', { '@/lib/form-security': forms(), '@/lib/signup-rate-limit': { limitSignupForm: async () => {} }, '@/lib/klaviyo-server': { klaviyoServerSubscribe: async value => { calls.push(value); return { ok: success } } } }, { NEXT_PUBLIC_KLAVIYO_LIST_ID: 'owned-list', NEXT_PUBLIC_KLAVIYO_GIVEAWAY_LIST_ID: 'owned-giveaway' })
  assert.equal((await route.POST(req({ email: 'a@example.invalid' }))).status, 400)
  assert.equal((await route.POST(req({ company: 'bot', email: 'a@example.invalid', emailConsent: true }))).status, 200)
  assert.equal(calls.length, 0)
  assert.equal((await route.POST(req({ email: 'a@example.invalid', emailConsent: true, phone: '+15005550006' }))).status, 400)
  assert.equal((await route.POST(req({ email: 'a@example.invalid', emailConsent: true, channel: 'newsletter', listId: 'attacker-list' }))).status, 200)
  assert.equal(calls[0].listId, 'owned-list')
  success = false
  const response = await route.POST(req({ email: 'b@example.invalid', emailConsent: true }))
  assert.equal(response.status, 503)
  assert.equal((await response.json()).ok, false)
})

test('unconfigured marketing lists never send subscribers to a legacy fallback list', async () => {
  let called = false
  const route = load('app/api/giveaway/subscribe/route.ts', { '@/lib/form-security': forms(), '@/lib/signup-rate-limit': { limitSignupForm: async () => {} }, '@/lib/klaviyo-server': { klaviyoServerSubscribe: async () => { called = true; return { ok: true } } } })
  for (const channel of ['newsletter', 'giveaway']) {
    const response = await route.POST(req({ email: `${channel}@example.invalid`, emailConsent: true, channel }))
    assert.equal(response.status, 503)
    assert.equal((await response.json()).ok, false)
  }
  assert.equal(called, false)
})

test('support validates before delivery, uses a fixed recipient and reports provider failure', async () => {
  const sent = []
  let success = true
  const formSecurity = forms()
  const route = load('app/api/contact/route.ts', {
    '@/lib/form-security': formSecurity,
    '@/lib/contact-rate-limit': { limitContactForm: (request, email) => formSecurity.limitForm(request, email, 'contact') },
  }, { RESEND_API_KEY: 'test-only', SUPPORT_EMAIL_FROM: 'support@example.invalid' }, { fetch: async (url, init) => { sent.push(JSON.parse(init.body)); return { ok: success } } })
  assert.equal((await route.POST(req({ company: 'bot' }))).status, 200)
  assert.equal((await route.POST(req({ name: 'Person', email: 'bad', message: 'short' }))).status, 400)
  assert.equal(sent.length, 0)
  const body = { name: 'Person', email: 'a@example.invalid', message: 'Please help with my order.', topic: 'Order\r\nInjected', to: 'attacker@example.invalid' }
  assert.equal((await route.POST(req(body))).status, 200)
  assert.deepEqual(sent[0].to, ['info@motionbrand.com'])
  assert.equal(sent[0].from, 'support@example.invalid')
  assert.equal(sent[0].reply_to, body.email)
  assert.equal(/[\r\n]/.test(sent[0].subject), false)
  success = false
  assert.equal((await route.POST(req(body))).status, 503)
})

test('contact shares hashed production limits across instances without the legacy database', async () => {
  const calls = [], counts = new Map()
  const formSecurity = forms({ NODE_ENV: 'production' })
  const mocks = {
    '@/lib/form-security': formSecurity,
    '@/lib/support-http': { supportClientKey: () => '192.0.2.42' },
    '@/lib/support-code-store': {
      supportCodeStoreConfigured: () => true,
      getSupportCodeStore: async () => ({ limit: async (hash, maximum, windowMs) => {
        calls.push({ hash, maximum, windowMs })
        const hits = (counts.get(hash) || 0) + 1
        counts.set(hash, hits)
        return hits <= maximum
      } }),
    },
  }
  const env = { NODE_ENV: 'production', SUPPORT_SESSION_SECRET: 'a'.repeat(64) }
  const first = load('lib/contact-rate-limit.ts', mocks, env, { Buffer })
  const second = load('lib/contact-rate-limit.ts', mocks, env, { Buffer })
  await first.limitContactForm(req({}), 'Customer@example.invalid')
  await second.limitContactForm(req({}), 'customer@example.invalid')
  await first.limitContactForm(req({}), 'customer@example.invalid')
  await assert.rejects(second.limitContactForm(req({}), 'customer@example.invalid'), error => error.status === 429)
  assert.equal(counts.size, 2)
  assert.ok(calls.every(call => /^[a-f0-9]{64}$/.test(call.hash) && call.windowMs === 900000))
  assert.deepEqual(calls.slice(0, 2).map(call => call.maximum), [20, 3])
  assert.ok(!JSON.stringify(calls).includes('customer@'))
  assert.ok(!JSON.stringify(calls).includes('192.0.2.42'))
})

test('contact fails closed during a shared-store outage and uses legacy limits only when unconfigured', async () => {
  const formSecurity = forms({ NODE_ENV: 'production' })
  let fallbackCalls = 0, configured = true
  const limiter = load('lib/contact-rate-limit.ts', {
    '@/lib/form-security': { ...formSecurity, limitForm: async () => { fallbackCalls++ } },
    '@/lib/support-http': { supportClientKey: () => 'test-ip' },
    '@/lib/support-code-store': {
      supportCodeStoreConfigured: () => configured,
      getSupportCodeStore: async () => { throw new Error('PRIVATE PROVIDER DATA') },
    },
  }, { NODE_ENV: 'production', SUPPORT_SESSION_SECRET: 'b'.repeat(64) }, { Buffer })
  await assert.rejects(limiter.limitContactForm(req({}), 'customer@example.invalid'), error => error.status === 503 && !error.message.includes('PRIVATE'))
  assert.equal(fallbackCalls, 0)
  configured = false
  await limiter.limitContactForm(req({}), 'customer@example.invalid')
  assert.equal(fallbackCalls, 1)
})

test('giveaway CSV cannot be opened with a URL key or a non-admin session', async () => {
  for (const admin of [null, { role: 'manager' }]) {
    let accessed = false
    const route = load('app/api/giveaway/export/route.ts', { '@/lib/hq-session': { getSessionAdmin: async () => admin }, '@/lib/giveaway-db': { dbReady: () => true, getAllEntrants: async () => { accessed = true; return [] } } })
    assert.equal((await route.GET(req({}))).status, 401)
    assert.equal(accessed, false)
  }
  const route = load('app/api/giveaway/export/route.ts', { '@/lib/hq-session': { getSessionAdmin: async () => ({ role: 'admin' }) }, '@/lib/giveaway-db': { dbReady: () => true, getAllEntrants: async () => [{ first_name: '=2+2', email: 'a@example.invalid' }] } })
  const response = await route.GET()
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.equal((await response.text()).includes("'=2+2"), true)
})


test('local Next origin normalization allows only same-origin loopback requests outside production', async () => {
  const request = (origin='http://127.0.0.1:3199', site='same-origin', host='127.0.0.1:3199') => new Request('http://localhost:3199/api/test', {method:'POST',headers:{origin,host,'sec-fetch-site':site,'content-type':'application/json'},body:'{}'})
  await forms({NODE_ENV:'development'}).readForm(request())
  for (const r of [request('https://evil.invalid'),request('http://127.0.0.1:9999'),request(undefined,'cross-site'),request(undefined,undefined,'evil.invalid')]) await assert.rejects(forms({NODE_ENV:'development'}).readForm(r),e=>e.status===403)
  await assert.rejects(forms({NODE_ENV:'production'}).readForm(request()),e=>e.status===403)
})


test('affiliate HQ has no implicit owner accounts; only explicitly configured owners receive root access', async () => {
  const mocks = { './affiliate-db': { sql: null, ensureAffiliateSchema: async () => {} }, './affiliate-auth': {} }
  const closed = load('lib/hq-admins.ts', mocks)
  assert.equal(await closed.getAdmin('ace@motionpouches.com'), null)
  assert.equal(await closed.getAdmin('ceo@motionpouches.com'), null)
  const configured = load('lib/hq-admins.ts', mocks, { AFFILIATE_ADMIN_EMAILS: 'owner@example.invalid,second@example.invalid' })
  assert.equal((await configured.getAdmin('OWNER@example.invalid')).root, true)
  assert.equal((await configured.getAdmin('second@example.invalid')).role, 'admin')
  assert.equal(await configured.getAdmin('someone@example.invalid'), null)
})

test('affiliate webhook uses its isolated signing key without changing the giveaway key', async () => {
  const calls = []
  const mocks = {
    'next/server': { NextResponse: { json: (body, init) => Response.json(body, init) } },
    '@/lib/shopify-webhook': { verifyShopifyHmac: (...args) => { calls.push(args); return false } },
    '@/lib/affiliate-commissions': {}, '@/lib/affiliate-db': {},
  }
  for (const file of ['app/api/affiliate/webhook/route.ts', 'app/api/affiliate/refund/route.ts']) {
    const route = load(file, mocks, { AFFILIATE_SHOPIFY_WEBHOOK_SECRET: 'affiliate-only', SHOPIFY_WEBHOOK_SECRET: 'giveaway-preserved' })
    const response = await route.POST(req({}))
    assert.equal(response.status, 401)
    assert.equal(calls.at(-1)[2], 'affiliate-only')
  }
})
