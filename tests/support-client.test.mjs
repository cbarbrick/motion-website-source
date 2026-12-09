import assert from 'node:assert/strict'
import test from 'node:test'
import { fetchSupportJson } from '../lib/support-client.ts'

test('client requests preserve payloads, disable caching/redirects and return server errors without retrying', async () => {
  let calls = 0
  const { response, data } = await fetchSupportJson('/api/support/auth/request-code', { method: 'POST', body: '{"email":"person@example.test"}' }, {
    fetchImpl: async (url, options) => {
      calls++
      assert.equal(url, '/api/support/auth/request-code')
      assert.equal(options.method, 'POST')
      assert.equal(options.body, '{"email":"person@example.test"}')
      assert.equal(options.cache, 'no-store')
      assert.equal(options.redirect, 'error')
      return Response.json({ error: 'Wait an hour.' }, { status: 429, headers: { 'Retry-After': '3600' } })
    },
  })
  assert.equal(response.status, 429)
  assert.equal(response.headers.get('retry-after'), '3600')
  assert.equal(data.error, 'Wait an hour.')
  assert.equal(calls, 1)
})

test('malformed replies and network failures show a useful generic error without private response text', async () => {
  for (const fetchImpl of [
    async () => new Response('PRIVATE PROVIDER ERROR'),
    async () => Response.json(null),
    async () => Response.json([]),
    async () => Response.json('PRIVATE PROVIDER ERROR'),
    async () => { throw new Error('PRIVATE NETWORK ERROR') },
  ]) {
    await assert.rejects(fetchSupportJson('/api/support/orders', {}, { fetchImpl }), error => {
      assert.match(error.message, /check your connection/)
      assert.doesNotMatch(error.message, /PRIVATE/)
      return true
    })
  }
})

test('a stalled request times out, aborts the connection and never retries', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let calls = 0; let signal
  const pending = fetchSupportJson('/api/support/orders', {}, { timeoutMs: 1000, fetchImpl: async (_url, init) => {
    calls++; signal = init.signal
    return new Promise((_, reject) => signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError'))))
  } })
  const rejected = assert.rejects(pending, /took too long to confirm/)
  t.mock.timers.tick(1000)
  await rejected
  assert.equal(signal.aborted, true)
  assert.equal(calls, 1)
})

test('the deadline includes response-body reading, not only response headers', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let reading = false
  const pending = fetchSupportJson('/api/support/entries', {}, { timeoutMs: 1000, fetchImpl: async () => ({
    json: () => { reading = true; return new Promise(() => {}) },
  }) })
  await Promise.resolve()
  assert.equal(reading, true)
  const rejected = assert.rejects(pending, /took too long to confirm/)
  t.mock.timers.tick(1000)
  await rejected
})

test('component cancellation prevents an obsolete request from continuing', async () => {
  const parent = new AbortController()
  let signal
  const pending = fetchSupportJson('/api/support/entries', { signal: parent.signal }, { fetchImpl: async (_url, init) => {
    signal = init.signal
    return new Promise((_, reject) => signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError'))))
  } })
  const rejected = assert.rejects(pending, { name: 'AbortError' })
  parent.abort()
  await rejected
  assert.equal(signal.aborted, true)
  await assert.rejects(fetchSupportJson('/api/support/entries', { signal: parent.signal }, { fetchImpl: async () => assert.fail('Cancelled request must not start') }), { name: 'AbortError' })
})

test('completed requests release their deadline and parent cancellation listener', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const parent = new AbortController(); let signal
  await fetchSupportJson('/api/support/auth/logout', { signal: parent.signal }, { timeoutMs: 1000, fetchImpl: async (_url, init) => {
    signal = init.signal; return Response.json({ ok: true })
  } })
  parent.abort()
  t.mock.timers.tick(1000)
  assert.equal(signal.aborted, false)
})
