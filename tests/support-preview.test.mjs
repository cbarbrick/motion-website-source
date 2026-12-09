import assert from 'node:assert/strict'
import test from 'node:test'
import { supportPreviewOrigin } from '../lib/support-preview.ts'
import { requireSupportOrigin, supportCookieIsSecure } from '../lib/support-http.ts'
import { handleSupportLogout } from '../lib/support-auth.ts'

const preview = 'https://motion-test-3000.use2.devtunnels.ms'
const local = 'http://localhost:3000/api/support/auth/request-code'

function environment(t, overrides = {}) {
  for (const [key, value] of Object.entries({ NODE_ENV: 'development', VERCEL: null, SUPPORT_PREVIEW_ORIGIN: preview, ...overrides })) {
    const previous = process.env[key]
    if (value === null) delete process.env[key]; else process.env[key] = value
    t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous })
  }
}
function request(headers = {}, url = local) {
  return new Request(url, { method: 'POST', headers: { Origin: preview, Host: 'localhost:3000', 'Sec-Fetch-Site': 'same-origin', ...headers } })
}

test('only the configured HTTPS preview can pass the local origin check', t => {
  environment(t)
  assert.equal(supportPreviewOrigin(), preview)
  assert.equal(requireSupportOrigin(request()), null)
  assert.equal(supportCookieIsSecure(request()), true)
  assert.equal(requireSupportOrigin(request({ Origin: 'http://localhost:3000' })), null)
  assert.equal(supportCookieIsSecure(request({ Origin: 'http://localhost:3000' })), false)
})

test('other origins and forged forwarding headers cannot use the preview exception', t => {
  environment(t)
  for (const headers of [
    { Origin: '' },
    { Origin: 'null' },
    { Origin: 'https://other-3000.use2.devtunnels.ms' },
    { Origin: `${preview}.evil.test` },
    { Origin: preview.replace('https:', 'http:') },
    { Origin: `${preview}/entries` },
    { Origin: `${preview}:444` },
    { Origin: 'https://evil.test', Host: new URL(preview).host, 'X-Forwarded-Host': new URL(preview).host, 'X-Forwarded-Proto': 'https' },
    { 'Sec-Fetch-Site': 'cross-site' },
  ]) assert.equal(requireSupportOrigin(request(headers)).status, 403)
  assert.equal(requireSupportOrigin(request({}, 'http://unconfigured.test/api/support/auth/request-code')).status, 403)
})

test('VS Code rewritten local Origin requires the exact configured tunnel and same-origin metadata', t => {
  environment(t)
  const url = local.replace('http:', 'https:')
  const headers = { Origin: 'http://localhost:3000', 'X-Forwarded-Host': new URL(preview).host, 'X-Forwarded-Proto': 'https' }
  assert.equal(requireSupportOrigin(request(headers, url)), null)
  for (const changed of [
    { Origin: 'https://evil.test' },
    { Origin: 'http://localhost:4000' },
    { Host: 'other.test' },
    { 'Sec-Fetch-Site': '' },
    { 'Sec-Fetch-Site': 'same-site' },
    { 'Sec-Fetch-Site': 'cross-site' },
    { 'X-Forwarded-Host': 'other-3000.use2.devtunnels.ms' },
    { 'X-Forwarded-Host': `${new URL(preview).host},other.test` },
    { 'X-Forwarded-Proto': 'http' },
  ]) assert.equal(requireSupportOrigin(request({ ...headers, ...changed }, url)).status, 403)
  process.env.SUPPORT_PREVIEW_ORIGIN = ''
  assert.equal(requireSupportOrigin(request(headers, url)).status, 403)
  process.env.SUPPORT_PREVIEW_ORIGIN = preview
  process.env.NODE_ENV = 'production'
  assert.equal(requireSupportOrigin(request(headers, url)).status, 403)
})

test('preview exceptions are disabled in production, tests, and Vercel', t => {
  environment(t)
  for (const nodeEnv of ['production', 'test']) {
    process.env.NODE_ENV = nodeEnv
    assert.equal(supportPreviewOrigin(), null)
    assert.equal(requireSupportOrigin(request()).status, 403)
  }
  process.env.NODE_ENV = 'development'
  process.env.VERCEL = '1'
  assert.equal(supportPreviewOrigin(), null)
  assert.equal(requireSupportOrigin(request()).status, 403)
})

test('preview configuration rejects wildcard, non-HTTPS, credentials, paths, and malformed URLs', t => {
  environment(t)
  for (const value of ['', 'null', '*', 'https://*.devtunnels.ms', 'http://motion.test', 'https://user:pass@motion.test', `${preview}/entries`, `${preview}?allow=all`, `${preview}#fragment`, `${preview},https://other.test`]) {
    process.env.SUPPORT_PREVIEW_ORIGIN = value
    assert.equal(supportPreviewOrigin(), null, value)
    assert.equal(requireSupportOrigin(request()).status, 403, value)
  }
  process.env.SUPPORT_PREVIEW_ORIGIN = `${preview}/`
  assert.equal(supportPreviewOrigin(), preview)
})

test('preview logout clears all support cookies securely without fetching providers', async t => {
  environment(t)
  t.mock.method(globalThis, 'fetch', () => assert.fail('Unexpected network'))
  const response = await handleSupportLogout(request())
  assert.equal(response.status, 200)
  assert.equal(response.headers.getSetCookie().length, 4)
  assert.ok(response.headers.getSetCookie().every(value => value.includes('Max-Age=0') && value.endsWith('; Secure')))
})
