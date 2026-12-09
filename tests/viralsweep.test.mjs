import assert from 'node:assert/strict'
import test from 'node:test'
import { createGiveawayReader, getGiveawaySummaryForEmail, calculateSingleWinnerChancePercent } from '../lib/viralsweep.ts'

const config = { key: 'test-key-never-live', promotionId: 'test-promotion' }
const person = (email, entries_total, extra = {}) => ({ email, entries_total, ...extra })
const json = (entries, extra = {}) => new Response(JSON.stringify({ entries, ...extra }))
const pageNumber = input => Number(new URL(input).searchParams.get('page'))

test('verified Gmail dots and plus tags resolve the provider record without changing its total', async () => {
  const read = createGiveawayReader(config, async input => json(pageNumber(input) === 1
    ? [person('subscribername@gmail.com', 745), person('other@gmail.com', 255)] : []))
  for (const email of [' Subscriber.Name@gmail.com ', 'subscriber.name+orders@gmail.com', 'subscribername@gmail.com']) {
    const result = await read(email)
    assert.equal(result.status, 'available')
    assert.equal(result.entries, 745)
    assert.equal(result.totalRecordedEntries, 1000)
    assert.equal(result.winChancePercent, 74.5)
  }
})

test('personal fallback canonicalizes Gmail search and checks the entire result identity', async () => {
  const read = createGiveawayReader(config, async input => {
    const url = new URL(input)
    if (!url.searchParams.has('query')) throw new Error('Pool unavailable')
    assert.equal(url.searchParams.get('query'), 'subscribername@gmail.com')
    return json(pageNumber(input) === 1 ? [person('subscriber.name+shop@gmail.com', 745), person('othersubscribername@gmail.com', 999)] : [])
  })
  const result = await read('subscriber.name+orders@gmail.com')
  assert.equal(result.status, 'available')
  assert.equal(result.entries, 745)
  assert.equal(result.winChancePercent, null)
})

test('dots and plus tags remain distinct on non-Gmail and Workspace domains', async () => {
  for (const domain of ['hotmail.com', 'live.com', 'workspace.example', 'gmail.com.attacker.test']) {
    const read = createGiveawayReader(config, async input => json(pageNumber(input) === 1 ? [person(`firstlast@${domain}`, 100)] : []))
    assert.equal((await read(`first.last@${domain}`)).status, 'not_found')
    assert.equal((await read(`firstlast+orders@${domain}`)).status, 'not_found')
  }
})

test('colliding Gmail provider records fail closed instead of merging or picking a balance', async () => {
  const read = createGiveawayReader(config, async input => json(pageNumber(input) === 1
    ? [person('first.last@gmail.com', 100), person('firstlast+shop@gmail.com', 200)] : []))
  assert.equal((await read('firstlast@gmail.com')).status, 'unavailable')
})

test('missing configuration, invalid emails, and invalid promotions never fetch', async t => {
  const previous = process.env.VIRALSWEEP_API_KEY
  delete process.env.VIRALSWEEP_API_KEY
  t.after(() => { if (previous === undefined) delete process.env.VIRALSWEEP_API_KEY; else process.env.VIRALSWEEP_API_KEY = previous })
  const network = t.mock.method(globalThis, 'fetch', () => assert.fail('Unexpected request'))
  assert.equal((await getGiveawaySummaryForEmail('person@example.com')).status, 'not_configured')
  assert.equal((await getGiveawaySummaryForEmail('bad email')).status, 'unavailable')
  assert.equal((await createGiveawayReader({ ...config, promotionId: '../escape' })('person@example.com')).status, 'unavailable')
  assert.equal(network.mock.callCount(), 0)
})

test('all recorded entry weights, including zero and bonus/free weights, form the estimate; no PII leaves the adapter', async () => {
  let calls = 0
  const read = createGiveawayReader(config, async (input, options) => {
    calls++
    const url = new URL(input)
    assert.equal(url.origin, 'https://app.viralsweep.com')
    assert.equal(url.pathname, '/api/entries/test-promotion')
    assert.equal(url.searchParams.has('query'), false)
    assert.equal(url.searchParams.get('count'), '500')
    assert.equal(options.method, 'GET'); assert.equal(options.cache, 'no-store'); assert.equal(options.redirect, 'error')
    assert.equal(options.headers['x-api-key'], config.key)
    assert.ok(options.signal instanceof AbortSignal)
    return json(pageNumber(input) === 1 ? [
      person('PERSON@example.com', '145', { ip: '192.0.2.1', login_link: 'secret login', fields: { first_name: 'Private' } }),
      person('other-person@example.com', 9855), person('zero@example.com', 0),
    ] : [], { total: 3, total_entries: 999999 }) // Ignore undocumented totals.
  }, () => Date.parse('2026-10-13T12:00:00Z'))
  const result = await read(' Person@example.com ')
  assert.deepEqual(result, { status: 'available', source: 'viralsweep', entries: 145, totalRecordedEntries: 10000, oddsBasis: 'recorded_entries_estimate', winChancePercent: 1.4500000000000002, oddsUnavailableReason: null, updatedAt: '2026-10-13T12:00:00.000Z' })
  assert.equal(calls, 2) // A short page alone is not proof of completion.
  assert.equal((await read('zero@example.com')).winChancePercent, 0)
  assert.deepEqual(await read('absent@example.com'), { status: 'not_found', source: 'viralsweep' })
  assert.equal(calls, 2)
  assert.doesNotMatch(JSON.stringify(result), /@|Private|secret login|192\.0\.2|test-key/)
})

test('multiple pages are fully summed, including a last short page and a provider page-size cap', async () => {
  const pages = [
    [person('first@example.com', 100)],
    [person('person@example.com', 200), person('last@example.com', 700)],
    [],
  ]
  let calls = 0
  const read = createGiveawayReader(config, async input => { calls++; return json(pages[pageNumber(input) - 1]) })
  const result = await read('person@example.com')
  assert.equal(result.entries, 200); assert.equal(result.totalRecordedEntries, 1000); assert.equal(result.winChancePercent, 20)
  assert.equal(calls, 3)
})

test('simultaneous customers share one scan but receive only their own counts', async () => {
  let release
  const gate = new Promise(resolve => { release = resolve })
  let calls = 0
  const read = createGiveawayReader(config, async input => {
    calls++; await gate
    return json(pageNumber(input) === 1 ? [person('a@example.com', 30), person('b@example.com', 70)] : [])
  })
  const a = read('a@example.com'); const b = read('b@example.com')
  release()
  const result = await Promise.all([a, b])
  assert.deepEqual(result.map(x => x.winChancePercent), [30, 70])
  assert.equal(calls, 2)
})

test('five-minute cache expires; numerator and denominator refresh together', async () => {
  let now = 1_000_000; let generation = 1; let calls = 0
  const read = createGiveawayReader(config, async input => {
    calls++
    return json(pageNumber(input) === 1 ? [person('person@example.com', generation * 20), person('other@example.com', 80)] : [])
  }, () => now)
  const initial = await read('person@example.com')
  now += 299_999; generation = 2
  assert.deepEqual(await read('person@example.com'), initial); assert.equal(calls, 2)
  now += 1
  const refreshed = await read('person@example.com')
  assert.equal(refreshed.entries, 40); assert.equal(refreshed.totalRecordedEntries, 120)
  assert.equal(calls, 4); assert.notEqual(refreshed.updatedAt, initial.updatedAt)
})

test('empty giveaway and a zero-weight pool cannot produce invented odds', async () => {
  const empty = createGiveawayReader(config, async () => json([]))
  assert.equal((await empty('person@example.com')).status, 'not_found')
  const zero = createGiveawayReader(config, async input => json(pageNumber(input) === 1 ? [person('person@example.com', 0)] : []))
  const result = await zero('person@example.com')
  assert.equal(result.entries, 0); assert.equal(result.totalRecordedEntries, 0)
  assert.equal(result.winChancePercent, null); assert.equal(result.oddsUnavailableReason, 'empty_pool')
})

test('invalid, duplicate, overflowing, or incomplete pools preserve a separately verified count with no percentage', async () => {
  const badBodies = [
    { entries: [person('person@example.com', -1)] },
    { entries: [person('person@example.com', 2.5)] },
    { entries: [person('person@example.com', null)] },
    { entries: [person('person@example.com', '1x')] },
    { entries: [person('person@example.com', '')] },
    { entries: [person('person@example.com', '9007199254740992')] },
    { entries: [person('person@example.com', Number.MAX_SAFE_INTEGER), person('other@example.com', 1)] },
    { entries: [person('person@example.com', 1), person('PERSON@example.com', 2)] },
    { entries: [person('invalid email', 100)] },
    { entries: {} }, { entries: [], error: 'secret provider error' },
  ]
  for (const bad of badBodies) {
    const read = createGiveawayReader(config, async input => {
      const url = new URL(input)
      if (!url.searchParams.has('query')) return new Response(JSON.stringify(bad))
      assert.equal(url.searchParams.get('query'), 'person@example.com')
      return json(pageNumber(input) === 1 ? [person('not-person@example.com', 5000), person('PERSON@example.com', 25)] : [])
    })
    const result = await read('person@example.com')
    assert.equal(result.entries, 25); assert.equal(result.totalRecordedEntries, null)
    assert.equal(result.winChancePercent, null); assert.equal(result.oddsBasis, null)
    assert.equal(result.oddsUnavailableReason, 'recorded_total_unavailable')
  }
})

test('page overlap and scan cap never publish a partial denominator', async () => {
  for (const overlap of [false, true]) {
    let pages = 0
    const read = createGiveawayReader(config, async input => {
      const url = new URL(input)
      if (url.searchParams.has('query')) return json(pageNumber(input) === 1 ? [person('person@example.com', 10)] : [])
      pages++
      return json([person(`entry${overlap ? 1 : pageNumber(input)}@example.com`, 1)])
    })
    const result = await read('person@example.com')
    assert.equal(result.entries, 10); assert.equal(result.winChancePercent, null)
    assert.equal(pages, overlap ? 2 : 200)
  }
})

test('failed refresh does not reuse an expired total and retries scans only after cooldown', async () => {
  let now = 1_000_000; let fail = false; let scans = 0
  const read = createGiveawayReader(config, async input => {
    if (new URL(input).searchParams.has('query')) return json(pageNumber(input) === 1 ? [person('person@example.com', 20)] : [])
    if (pageNumber(input) === 1) scans++
    if (fail) return new Response('secret', { status: 503 })
    return json(pageNumber(input) === 1 ? [person('person@example.com', 10)] : [])
  }, () => now)
  assert.equal((await read('person@example.com')).winChancePercent, 100)
  now += 300_000; fail = true
  const failed = await read('person@example.com')
  assert.equal(failed.entries, 20); assert.equal(failed.winChancePercent, null)
  await read('person@example.com'); assert.equal(scans, 2)
  now += 30_000; await read('person@example.com'); assert.equal(scans, 3)
})

test('failed personal lookup, duplicates, bounded pages, HTTP errors and oversized bodies stay generic', async () => {
  const failures = [
    () => new Response('secret', { status: 429 }),
    () => new Response('<html>secret</html>'),
    () => new Response('x'.repeat(2 * 1024 * 1024 + 1)),
    () => new Response('{}', { headers: { 'content-length': '3000000' } }),
    () => json([person('person@example.com', true)]),
    () => json([person('person@example.com', '2'), person('person@example.com', '2')]),
    () => json([person('other@example.com', 20)]), // Never ends: bounded fallback.
    () => { throw new Error('secret provider body') },
  ]
  for (const failure of failures) {
    const read = createGiveawayReader(config, async input => new URL(input).searchParams.has('query') ? failure() : new Response('', { status: 503 }))
    assert.deepEqual(await read('person@example.com'), { status: 'unavailable', source: 'viralsweep' })
  }
})

test('pool scan has a 45-second deadline and fallback has an eight-second deadline', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let fallbackStarted
  const fallback = new Promise(resolve => { fallbackStarted = resolve })
  const read = createGiveawayReader(config, async (input, options) => {
    if (new URL(input).searchParams.has('query')) fallbackStarted()
    return new Promise((_resolve, reject) => options.signal.addEventListener('abort', () => reject(new Error('private')), { once: true }))
  })
  const pending = read('person@example.com')
  t.mock.timers.tick(45_000)
  await fallback
  t.mock.timers.tick(8_000)
  assert.deepEqual(await pending, { status: 'unavailable', source: 'viralsweep' })
})

test('one-winner math uses entry weights rather than entrant headcount or spend', () => {
  assert.ok(Math.abs(calculateSingleWinnerChancePercent(145, 10000) - 1.45) < 1e-12)
  assert.equal(calculateSingleWinnerChancePercent(0, 10), 0)
  assert.equal(calculateSingleWinnerChancePercent(10, 10), 100)
  for (const pair of [[1, 0], [11, 10], [-1, 10], [1.5, 10], [1, NaN], [Infinity, 10], [1, Number.MAX_SAFE_INTEGER + 1]]) assert.equal(calculateSingleWinnerChancePercent(...pair), null)
})
