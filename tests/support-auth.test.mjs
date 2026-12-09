import assert from 'node:assert/strict'
import test from 'node:test'
import { randomBytes, createHash } from 'node:crypto'
import { exportJWK, generateKeyPair, SignJWT } from 'jose'
import { createShopifySupportAuth, handleSupportLogin, handleSupportCallback, handleSupportLogout, getSupportSessionEmail, supportAuthReady } from '../lib/support-auth.ts'
import { createSupportRateLimiter } from '../lib/support-rate-limit.ts'
import { requireSupportOrigin, supportJson, supportClientKey } from '../lib/support-http.ts'

const origin = 'https://motion.example.test'
const issuer = 'https://shopify.com/authentication/62024319047'
const callbackUrl = `${origin}/api/support/auth/callback`
const clientId = 'test-customer-client-id'
const { publicKey, privateKey } = await generateKeyPair('RS256')
const publicJwk = { ...await exportJWK(publicKey), kid: 'offline-key', alg: 'RS256', use: 'sig' }
const { privateKey: otherKey } = await generateKeyPair('RS256')
const metadata = { issuer, authorization_endpoint: `${issuer}/oauth/authorize`, token_endpoint: `${issuer}/oauth/token`, jwks_uri: `${issuer}/.well-known/jwks.json` }

function cookies(response) { return response.headers.getSetCookie().map(value => value.split(';')[0]).join('; ') }
function environment(t, overrides) {
  for (const [key, value] of Object.entries(overrides)) {
    const previous = process.env[key]
    if (value === null) delete process.env[key]; else process.env[key] = value
    t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous })
  }
}

function fixture(options = {}) {
  let time = Date.now()
  let nonce = ''
  let used = false
  let flowCookie = ''
  let state = ''
  let challenge = ''
  const calls = []
  const config = { storeDomain: 'xj6z14-1c.myshopify.com', clientId, callbackUrl, sessionKey: randomBytes(32), ...options.config }
  const fetchImpl = async (url, init) => {
    calls.push({ url, init })
    assert.equal(init.cache, 'no-store'); assert.equal(init.redirect, 'error'); assert.ok(init.signal instanceof AbortSignal)
    if (url.endsWith('/.well-known/openid-configuration')) return Response.json({ ...metadata, ...options.discovery })
    if (url === metadata.jwks_uri) return Response.json({ keys: [publicJwk] })
    assert.equal(url, metadata.token_endpoint)
    assert.equal(init.method, 'POST')
    const form = new URLSearchParams(init.body)
    assert.equal(form.get('grant_type'), 'authorization_code')
    assert.equal(form.get('client_id'), clientId)
    assert.equal(form.get('redirect_uri'), callbackUrl)
    assert.equal(createHash('sha256').update(form.get('code_verifier')).digest('base64url'), challenge)
    if (options.config?.clientSecret) assert.equal(init.headers.Authorization, `Basic ${Buffer.from(`${clientId}:${options.config.clientSecret}`).toString('base64')}`)
    else assert.equal(init.headers.Authorization, undefined)
    if (used || options.tokenFails) return Response.json({ error: 'invalid_grant', detail: 'PRIVATE PROVIDER TEXT' }, { status: 400 })
    used = true
    const now = Math.floor(time / 1000)
    const payload = { iss: issuer, aud: clientId, sub: 'gid://shopify/Customer/offline-test', exp: now + 3600, iat: now, nonce, email: 'Buyer@Example.test', email_verified: true, ...options.claims }
    const idToken = await new SignJWT(payload).setProtectedHeader({ alg: 'RS256', kid: 'offline-key' }).sign(options.invalidSignature ? otherKey : privateKey)
    return Response.json({ id_token: idToken, access_token: 'unused-access-token', refresh_token: 'unused-refresh-token', expires_in: 3600 })
  }
  const auth = createShopifySupportAuth({ config, fetchImpl, now: () => time })
  return {
    auth, calls, config, advance: milliseconds => { time += milliseconds },
    async login(returnTo = '') {
      const response = await auth.login(new Request(`${origin}/api/support/auth/login?returnTo=${encodeURIComponent(returnTo)}`, { method: 'POST', headers: { Origin: origin } }))
      const data = await response.json()
      assert.equal(response.status, 200)
      const url = new URL(data.url)
      state = url.searchParams.get('state'); nonce = url.searchParams.get('nonce'); challenge = url.searchParams.get('code_challenge')
      flowCookie = cookies(response)
      return { response, url, flowCookie, state, nonce }
    },
    callback(overrides = {}) {
      const url = new URL(callbackUrl)
      url.searchParams.set('code', 'single-use-code')
      url.searchParams.set('state', overrides.state ?? state)
      if (overrides.error) url.searchParams.set('error', overrides.error)
      if (overrides.duplicate) url.searchParams.append('state', state)
      if (overrides.redirect) url.searchParams.set('returnTo', overrides.redirect)
      return auth.callback(new Request(url, { headers: { Cookie: overrides.cookie ?? flowCookie } }))
    },
  }
}

test('Shopify login uses identity-only scope, unpredictable state/nonce, PKCE and encrypted callback cookie', async () => {
  const f = fixture()
  const { response, url, flowCookie, state, nonce } = await f.login()
  assert.equal(url.origin, 'https://shopify.com')
  assert.equal(url.searchParams.get('scope'), 'openid email')
  assert.equal(url.searchParams.get('redirect_uri'), callbackUrl)
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256')
  for (const value of [state, nonce, url.searchParams.get('code_challenge')]) assert.match(value, /^[a-zA-Z0-9_-]{43}$/)
  assert.ok(!flowCookie.includes(state)); assert.ok(!flowCookie.includes(nonce))
  assert.match(response.headers.get('set-cookie'), /HttpOnly; SameSite=Lax; Max-Age=600; Secure/)
  assert.equal(response.headers.get('cache-control'), 'no-store, private')
})

test('signed verified Shopify identity becomes a short encrypted entry session without a database or mail', async () => {
  const f = fixture()
  await f.login()
  const response = await f.callback({ redirect: 'https://evil.example' })
  assert.equal(response.status, 303)
  assert.equal(response.headers.get('location'), `${origin}/entries`)
  assert.equal(response.headers.get('referrer-policy'), 'no-referrer')
  const sessionCookies = cookies(response)
  assert.ok(!sessionCookies.includes('Buyer')); assert.ok(!sessionCookies.includes('access-token'))
  assert.match(response.headers.getSetCookie()[1], /HttpOnly; SameSite=Strict; Max-Age=900; Secure/)
  const request = new Request(`${origin}/api/support/entries?email=someone-else@example.test`, { headers: { Cookie: sessionCookies } })
  assert.equal(await f.auth.sessionEmail(request), 'buyer@example.test')
  f.advance(901000)
  assert.equal(await f.auth.sessionEmail(request), null)
})

test('login returns only to fixed support destinations kept in the encrypted flow', async () => {
  for (const [requested, expected] of [['orders', '/support#tracking'], ['payments', '/support#payments'], ['https://evil.example', '/entries'], ['//evil.example', '/entries']]) {
    const f = fixture()
    await f.login(requested)
    const response = await f.callback({ redirect: 'https://evil.example' })
    assert.equal(response.headers.get('location'), origin + expected)
  }
})

test('bad state, missing or duplicate cookies, duplicate query state and expired flow fail before token exchange', async () => {
  for (const mode of ['wrong-state', 'no-cookie', 'duplicate-cookie', 'expired', 'duplicate-state', 'cancelled']) {
    const f = fixture()
    const start = await f.login()
    if (mode === 'expired') f.advance(601000)
    const options = mode === 'wrong-state' ? { state: 'wrong' } : mode === 'no-cookie' ? { cookie: '' }
      : mode === 'duplicate-cookie' ? { cookie: `${start.flowCookie}; ${start.flowCookie}` }
      : mode === 'duplicate-state' ? { duplicate: true } : mode === 'cancelled' ? { error: 'access_denied' } : {}
    const response = await f.callback(options)
    assert.equal(response.headers.get('location'), `${origin}/entries?account=retry`)
    assert.equal(f.calls.length, 1)
    assert.ok(response.headers.getSetCookie().every(value => value.includes('Max-Age=0')))
  }
})

test('nonce, signature, issuer, audience, authorized party, expiry and verified-email claims are enforced', async () => {
  const cases = [
    { claims: { nonce: 'wrong' } }, { claims: { iss: 'https://evil.example' } },
    { claims: { aud: 'another-client' } }, { claims: { azp: 'another-client' } },
    { claims: { aud: [clientId, 'another-client'] } }, { claims: { exp: 1 } },
    { claims: { iat: 1 } }, { claims: { email_verified: false } },
    { claims: { email_verified: 'true' } }, { claims: { email: null } },
    { claims: { email: 'not an email' } }, { invalidSignature: true },
  ]
  for (const options of cases) {
    const f = fixture(options)
    await f.login()
    const response = await f.callback()
    assert.equal(response.headers.get('location'), `${origin}/entries?account=retry`)
    assert.ok(response.headers.getSetCookie().every(value => value.includes('Max-Age=0')))
  }
})

test('authorization-code replay is rejected by the token exchange and never yields a second session', async () => {
  const f = fixture()
  await f.login()
  assert.equal((await f.callback()).headers.get('location'), `${origin}/entries`)
  assert.equal((await f.callback()).headers.get('location'), `${origin}/entries?account=retry`)
})

test('provider rejection is generic and confidential-client secrets stay in the server token request', async () => {
  const f = fixture({ tokenFails: true, config: { clientSecret: 'offline-test-secret' } })
  const { url } = await f.login()
  assert.ok(!url.href.includes('offline-test-secret'))
  const response = await f.callback()
  assert.equal(response.headers.get('location'), `${origin}/entries?account=retry`)
  assert.ok(!(await response.text()).includes('PRIVATE PROVIDER TEXT'))
})

test('tampered, duplicated, OAuth-flow and other-site cookies cannot select a customer', async () => {
  const f = fixture()
  const login = await f.login()
  const response = await f.callback()
  const cookie = cookies(response).split('; ').find(part => part.startsWith('motion_urus_support='))
  const token = cookie.split('=')[1]
  const parts = token.split('.')
  parts[3] = (parts[3][0] === 'a' ? 'b' : 'a') + parts[3].slice(1)
  for (const value of [`motion_urus_support=${parts.join('.')}`, `${cookie}; ${cookie}`, login.flowCookie, 'motion_urus_support=old-otp-token']) {
    assert.equal(await f.auth.sessionEmail(new Request(`${origin}/api/support/entries`, { headers: { Cookie: value } })), null)
  }
  const other = createShopifySupportAuth({ config: { ...f.config, callbackUrl: 'https://other.example.test/api/support/auth/callback' }, fetchImpl: async () => assert.fail('No fetch expected') })
  assert.equal(await other.sessionEmail(new Request(`${origin}/api/support/entries`, { headers: { Cookie: cookie } })), null)
})

test('discovery cannot send codes or credentials to another store or external endpoint', async () => {
  for (const discovery of [
    { issuer: 'https://shopify.com/authentication/other-shop' },
    { token_endpoint: 'https://evil.example/token' },
    { authorization_endpoint: 'https://shopify.com/authentication/another-shop/oauth/authorize' },
    { jwks_uri: 'https://shopify.com/authentication/62024319047/keys?redirect=evil' },
  ]) {
    const f = fixture({ discovery })
    await assert.rejects(f.login())
    assert.equal(f.calls.length, 1)
  }
})

test('a configured HTTPS callback cannot set a flow cookie on an unrelated/local origin', async () => {
  const f = fixture()
  const response = await f.auth.login(new Request('http://localhost:3000/api/support/auth/login', { method: 'POST', headers: { Origin: 'http://localhost:3000' } }))
  assert.equal(response.status, 503)
  assert.equal(f.calls.length, 0)
  assert.equal(response.headers.get('set-cookie'), null)
})

test('live setup requires Shopify client and HTTPS callback, with no Resend or database requirement', t => {
  environment(t, { SHOPIFY_CUSTOMER_CLIENT_ID: clientId, SHOPIFY_CUSTOMER_CALLBACK_URL: callbackUrl, SUPPORT_SESSION_SECRET: randomBytes(32).toString('hex'), DATABASE_URL: null, RESEND_API_KEY: null })
  assert.equal(supportAuthReady(), true)
  for (const invalid of ['http://localhost:3000/api/support/auth/callback', 'https://localhost/api/support/auth/callback', 'https://motion.example.test/elsewhere', `${callbackUrl}?next=evil`]) {
    process.env.SHOPIFY_CUSTOMER_CALLBACK_URL = invalid
    assert.equal(supportAuthReady(), false)
  }
  process.env.SHOPIFY_CUSTOMER_CALLBACK_URL = callbackUrl
  process.env.SUPPORT_SESSION_SECRET = 'weak-key'
  assert.equal(supportAuthReady(), false)
})

test('unconfigured routes make no external requests and logout clears only local entry cookies', async t => {
  environment(t, { SHOPIFY_CUSTOMER_CLIENT_ID: null, SHOPIFY_CUSTOMER_CALLBACK_URL: null, SUPPORT_SESSION_SECRET: null })
  const network = t.mock.method(globalThis, 'fetch', () => assert.fail('Unexpected network'))
  const request = new Request(`${origin}/api/support/auth/login`, { method: 'POST', headers: { Origin: origin } })
  assert.equal((await handleSupportLogin(request)).status, 503)
  assert.equal((await handleSupportCallback(new Request(callbackUrl))).status, 503)
  assert.equal(await getSupportSessionEmail(new Request(`${origin}/api/support/entries`)), null)
  const logout = await handleSupportLogout(new Request(`${origin}/api/support/auth/logout`, { method: 'POST', headers: { Origin: origin } }))
  assert.equal(logout.status, 200)
  assert.equal(logout.headers.getSetCookie().length, 4)
  assert.ok(logout.headers.getSetCookie().every(value => value.includes('Max-Age=0')))
  assert.equal(network.mock.callCount(), 0)
})

test('same-origin checks reject missing/external origins and preserve corroborated local aliases', async t => {
  environment(t, { VERCEL: null })
  const url = `${origin}/api/support/auth/login`
  assert.equal(requireSupportOrigin(new Request(url)).status, 403)
  assert.equal(requireSupportOrigin(new Request(url, { headers: { Origin: 'https://evil.example' } })).status, 403)
  assert.equal(requireSupportOrigin(new Request(url, { headers: { Origin: origin } })), null)
  assert.equal((await handleSupportLogout(new Request(url, { method: 'POST', headers: { Origin: 'https://evil.example' } }))).status, 403)
  const local = new Request('http://localhost:3000/api/support/auth/login', { headers: { Origin: 'http://127.0.0.1:3000', Host: '127.0.0.1:3000' } })
  assert.equal(requireSupportOrigin(local), null)
  for (const headers of [
    { Origin: 'http://127.0.0.1:3000', Host: 'other.example' },
    { Origin: 'http://127.0.0.1:4000', Host: '127.0.0.1:4000' },
    { Origin: 'https://127.0.0.1:3000', Host: '127.0.0.1:3000' },
    { Origin: 'http://127.0.0.1:3000', 'X-Forwarded-Host': '127.0.0.1:3000' },
    { Origin: 'http://127.0.0.1:3000', Host: '127.0.0.1:3000', 'Sec-Fetch-Site': 'cross-site' },
  ]) assert.equal(requireSupportOrigin(new Request(local.url, { headers })).status, 403)
  assert.equal(supportClientKey(new Request(url, { headers: { 'X-Forwarded-For': 'untrusted' } })), 'local')
  assert.equal(supportJson({ ok: true }).headers.get('cache-control'), 'no-store, private')
})

test('local request limiter enforces concurrent limits, expiry and bounded memory', async () => {
  let now = 1000
  const limited = createSupportRateLimiter(() => now, 2)
  const attempts = await Promise.all(Array.from({ length: 8 }, () => limited('same-customer', 3, 60)))
  assert.equal(attempts.filter(Boolean).length, 3)
  assert.equal(await limited('second-customer', 1, 60), true)
  assert.equal(await limited('third-customer', 1, 60), false)
  now += 60001
  assert.equal(await limited('third-customer', 1, 60), true)
  assert.equal(await limited('invalid', 0, 60), false)
})
