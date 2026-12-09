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
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText
  runInNewContext(source, {
    exports, Request, Response, URL, TextDecoder, AbortSignal, Buffer, Event,
    process: { env }, console: { error() {} },
    require: name => name === 'server-only' ? {} : name in mocks ? mocks[name] : require(name),
    ...globals,
  })
  return exports
}
const request = (email = 'customer@example.invalid', extra = {}) => new Request('https://www.motionpouches.com/api/giveaway/subscribe', {
  method: 'POST', headers: { origin: 'https://www.motionpouches.com', 'content-type': 'application/json' },
  body: JSON.stringify({ email, emailConsent: true, ...extra }),
})
function fixture() {
  const calls = [], counts = new Map()
  let available = true
  const env = { NODE_ENV: 'production', SUPPORT_SESSION_SECRET: 'a'.repeat(64) }
  const security = load('lib/form-security.ts', {}, env)
  const mocks = {
    '@/lib/form-security': security,
    '@/lib/support-http': { supportClientKey: () => '192.0.2.42' },
    '@/lib/support-code-store': {
      supportCodeStoreConfigured: () => true,
      getSupportCodeStore: async () => {
        if (!available) throw new Error('PRIVATE STORE DETAILS')
        return { limit: async (hash, maximum, windowMs) => {
          calls.push({ hash, maximum, windowMs })
          const hits = (counts.get(hash) || 0) + 1
          counts.set(hash, hits)
          return hits <= maximum
        } }
      },
    },
  }
  return { calls, counts, env, security, mocks, outage: () => { available = false },
    instance: () => load('lib/signup-rate-limit.ts', mocks, env),
  }
}

test('signup uses shared production counters without DATABASE_URL, across instances and normalized emails', async () => {
  const f = fixture(), first = f.instance(), second = f.instance()
  await first.limitSignupForm(request(), ' Customer@example.invalid ')
  await second.limitSignupForm(request(), 'customer@example.invalid')
  await first.limitSignupForm(request(), 'customer@example.invalid')
  await assert.rejects(second.limitSignupForm(request(), 'customer@example.invalid'), e => e.status === 429)
  assert.equal(f.counts.size, 2)
  assert.deepEqual(f.calls.slice(0, 2).map(x => x.maximum), [20, 3])
  assert.ok(f.calls.every(x => /^[a-f0-9]{64}$/.test(x.hash) && x.windowMs === 900000))
  assert.ok(!JSON.stringify(f.calls).includes('customer@'))
  assert.ok(!JSON.stringify(f.calls).includes('192.0.2.42'))
})

test('signup blocks an IP after twenty submissions even with different email addresses', async () => {
  const f = fixture()
  for (let i = 0; i < 20; i++) await f.instance().limitSignupForm(request(), `test${i}@example.invalid`)
  await assert.rejects(f.instance().limitSignupForm(request(), 'another@example.invalid'), e => e.status === 429)
})

test('signup buckets do not consume contact-form limits', async () => {
  const f = fixture(), signup = f.instance()
  for (let i = 0; i < 3; i++) await signup.limitSignupForm(request(), 'customer@example.invalid')
  const contact = load('lib/contact-rate-limit.ts', f.mocks, f.env)
  for (let i = 0; i < 3; i++) await contact.limitContactForm(request(), 'customer@example.invalid')
  for (let i = 0; i < 3; i++) await signup.limitMarketingEvent(request(), 'customer@example.invalid')
  assert.equal(f.counts.size, 6)
})

test('server-side marketing events still require consent and cannot bypass event restrictions', async () => {
  const f = fixture(), events = []
  const route = load('app/api/klaviyo/route.ts', {
    '@/lib/form-security': f.security, '@/lib/signup-rate-limit': f.instance(),
    '@/lib/privacy': { CONSENT_KEY: 'test_consent', parsePrivacy: value => JSON.parse(value) },
    '@/lib/klaviyo-server': { klaviyoServerEvent: async input => { events.push(input); return { ok: true } } },
  }, f.env)
  const event = (options = {}) => new Request('https://www.motionpouches.com/api/klaviyo', {
    method: 'POST', headers: { origin: 'https://www.motionpouches.com', 'content-type': 'application/json',
      cookie: `test_consent=${encodeURIComponent(JSON.stringify({ marketing: options.marketing ?? true }))}`,
      ...(options.gpc ? { 'sec-gpc': '1' } : {}),
    }, body: JSON.stringify({ email: 'customer@example.invalid', event: options.event || 'Submitted Email Signup', properties: { Source: 'test', private: 'omit' } }),
  })
  assert.equal((await route.POST(event({ marketing: false }))).status, 403)
  assert.equal((await route.POST(event({ gpc: true }))).status, 403)
  assert.equal((await route.POST(event({ event: 'Placed Order' }))).status, 400)
  assert.equal(events.length, 0)
  assert.equal((await route.POST(event())).status, 200)
  assert.equal(events.length, 1)
  assert.equal(events[0].properties.Source, 'test')
  assert.equal(events[0].properties.private, undefined)
})

test('signup fails closed on store outage or absent production configuration', async () => {
  const f = fixture(); f.outage()
  await assert.rejects(f.instance().limitSignupForm(request(), 'customer@example.invalid'), e => e.status === 503 && !e.message.includes('PRIVATE'))
  const unconfigured = load('lib/signup-rate-limit.ts', { ...f.mocks,
    '@/lib/support-code-store': { supportCodeStoreConfigured: () => false },
  }, f.env)
  await assert.rejects(unconfigured.limitSignupForm(request(), 'customer@example.invalid'), e => e.status === 503)
})

test('signup route validates consent, limits submissions, and uses only the configured list', async () => {
  const f = fixture(), provider = []
  const route = load('app/api/giveaway/subscribe/route.ts', {
    '@/lib/form-security': f.security, '@/lib/signup-rate-limit': f.instance(),
    '@/lib/klaviyo-server': { klaviyoServerSubscribe: async input => { provider.push(input); return { ok: true } } },
  }, { ...f.env, NEXT_PUBLIC_KLAVIYO_LIST_ID: 'newsletter', NEXT_PUBLIC_KLAVIYO_GIVEAWAY_LIST_ID: 'giveaway' })
  assert.equal((await route.POST(request('customer@example.invalid', { emailConsent: false }))).status, 400)
  assert.equal((await route.POST(request('customer@example.invalid', { company: 'bot' }))).status, 200)
  assert.equal(provider.length, 0)
  for (let i = 0; i < 3; i++) assert.equal((await route.POST(request('Customer@example.invalid', { channel: 'newsletter', listId: 'untrusted' }))).status, 200)
  const blocked = await route.POST(request('customer@example.invalid'))
  assert.equal(blocked.status, 429)
  assert.equal(blocked.headers.get('retry-after'), '900')
  assert.equal(provider.length, 3)
  assert.ok(provider.every(x => x.email === 'customer@example.invalid' && x.listId === 'newsletter'))
})

test('rejected Klaviyo credentials never return success or expose provider details', async () => {
  const f = fixture(), logs = []
  const route = load('app/api/giveaway/subscribe/route.ts', {
    '@/lib/form-security': f.security, '@/lib/signup-rate-limit': f.instance(),
    '@/lib/klaviyo-server': { klaviyoServerSubscribe: async () => ({ ok: false, status: 403, error: 'PRIVATE SECRET' }) },
  }, { ...f.env, NEXT_PUBLIC_KLAVIYO_GIVEAWAY_LIST_ID: 'giveaway' }, { console: { error: (...args) => logs.push(args) } })
  const res = await route.POST(request())
  assert.equal(res.status, 503)
  const result = await res.json()
  assert.equal(result.ok, false)
  assert.equal(logs[0][1].status, 403)
  assert.ok(!JSON.stringify([result, logs]).includes('PRIVATE'))
  assert.ok(!JSON.stringify(logs).includes('customer@'))
})

async function submitPopup({ allowed = true, success = true, company = '' } = {}) {
  const identified = [], steps = [], storage = new Map(), requests = []
  const win = Object.assign(new EventTarget(), { location: { pathname: '/' }, klaviyo: { identify: x => identified.push(x) } })
  const client = load('lib/klaviyo.ts', {
    './privacy': { hasConsent: () => allowed, privatePath: () => false },
    './checkout-url': { standardCheckoutUrl: value => value },
  }, {}, { window: win })
  let state = 0
  const jsx = (type, props) => ({ type, props })
  const popup = load('components/WelcomePopup.tsx', {
    react: { useEffect() {}, useRef: () => ({ current: null }), useState: initial => {
      const index = state++
      return [index === 1 ? company : index === 2 ? ' Customer@example.invalid ' : initial,
        value => { if (index === 0) steps.push(value) }]
    } },
    'react/jsx-runtime': { jsx, jsxs: jsx, Fragment: 'fragment' },
    '@/lib/campaign': { giveawayOn: () => true }, '@/lib/klaviyo': client,
    './FormHoneypot': { default: () => null },
  }, {}, { window: win, localStorage: { setItem: (k, v) => storage.set(k, v) },
    fetch: async (_, init) => { requests.push(JSON.parse(init.body)); return { ok: success, json: async () => ({ ok: success }) } },
  }).default()
  function find(node) {
    if (!node || typeof node !== 'object') return null
    if (node.type === 'form') return node
    for (const child of [node.props?.children].flat()) { const found = find(child); if (found) return found }
    return null
  }
  find(popup).props.onSubmit({ preventDefault() {} })
  await new Promise(resolve => setImmediate(resolve))
  return { identified, steps, storage, requests }
}

test('successful built-in signup identifies the browser only with marketing permission', async () => {
  const accepted = await submitPopup()
  assert.equal(accepted.identified[0].email, 'customer@example.invalid')
  assert.deepEqual(accepted.steps, [2])
  assert.equal(accepted.requests[0].emailConsent, true)
  const rejected = await submitPopup({ allowed: false })
  assert.equal(rejected.identified.length, 0)
  assert.deepEqual(rejected.steps, [2])
})

test('failed signup and honeypot submissions never identify a real browser', async () => {
  const failed = await submitPopup({ success: false })
  assert.equal(failed.identified.length, 0)
  assert.equal(failed.steps.length, 0)
  assert.equal(failed.storage.size, 0)
  assert.equal((await submitPopup({ company: 'bot' })).identified.length, 0)
})
