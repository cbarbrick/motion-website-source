import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

function compiled(path) {
  return ts.transpileModule(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
}
const source = compiled('lib/privacy.ts')
const routeSource = compiled('app/api/privacy-region/route.ts')
const choice = (analytics, marketing, days = 0) => ({ version: 1, analytics, marketing, updated: Date.now() - days * 86400000 })
const flush = () => new Promise(resolve => setImmediate(resolve))
function setup({ saved, gpc = false, response = { mode: 'us-opt-out', gpc: false }, failure = false } = {}) {
  const cookies = new Map(saved ? [['motion_privacy_v1', encodeURIComponent(JSON.stringify(saved))]] : [])
  const writes = [], calls = [], timers = new Map(), window = new EventTarget(), exports = {}
  const document = {
    get cookie() { return [...cookies].map(([k, v]) => `${k}=${v}`).join('; ') },
    set cookie(value) { writes.push(value); const [pair] = value.split(';'); const at = pair.indexOf('='); cookies.set(pair.slice(0, at), pair.slice(at + 1)) },
  }
  let reloads = 0, timerId = 0
  const location = { protocol: 'https:', hostname: 'www.motionpouches.com', reload() { reloads++ } }
  window.location = { pathname: '/shop' }
  const context = {
    exports, window, document, location, navigator: { globalPrivacyControl: gpc }, Event, AbortController,
    setTimeout(fn) { const id = ++timerId; timers.set(id, fn); return id }, clearTimeout(id) { timers.delete(id) },
    fetch: async (url, options) => {
      calls.push({ url, options })
      if (failure) throw new Error('offline')
      return { ok: true, json: async () => response }
    },
  }
  runInNewContext(source, context)
  return { api: exports, cookies, writes, calls, timers, window, document, context, reloads: () => reloads }
}

test('unknown location starts with no optional permissions, including saved acceptance', () => {
  for (const saved of [undefined, choice(true, true)]) {
    const { api } = setup({ saved })
    assert.equal(api.hasConsent('analytics'), false)
    assert.equal(api.hasConsent('marketing'), false)
  }
})

test('US defaults allow website tracking without fabricating saved consent', () => {
  const { api, cookies, writes } = setup()
  api.setPrivacyRegion('us-opt-out')
  assert.equal(api.hasConsent('analytics'), true)
  assert.equal(api.hasConsent('marketing'), true)
  assert.equal(api.hasExplicitConsent('analytics'), false)
  assert.equal(api.hasExplicitConsent('marketing'), false)
  assert.equal(cookies.size, 0)
  assert.equal(writes.length, 0)
})

test('non-US, failed and malformed region responses fail closed', async () => {
  for (const options of [{ response: { mode: 'opt-in' } }, { response: { mode: 'something-else' } }, { response: null }, { failure: true }]) {
    const s = setup(options), stop = s.api.startPrivacyRegion()
    await flush()
    assert.equal(s.api.privacyRegionSnapshot(), 'opt-in')
    assert.equal(s.api.hasConsent('analytics'), false)
    assert.equal(s.api.hasConsent('marketing'), false)
    assert.equal(s.calls[0].options.cache, 'no-store')
    stop()
  }
})

test('existing rejected or partial choices override US defaults', () => {
  for (const [analytics, marketing] of [[false, false], [true, false], [false, true]]) {
    const { api } = setup({ saved: choice(analytics, marketing) })
    api.setPrivacyRegion('us-opt-out')
    assert.equal(api.hasConsent('analytics'), analytics)
    assert.equal(api.hasConsent('marketing'), marketing)
  }
})

test('browser or request GPC blocks marketing even after Accept cookies', async () => {
  for (const browserGpc of [true, false]) {
    const s = setup({ gpc: browserGpc, response: { mode: 'us-opt-out', gpc: !browserGpc }, saved: choice(true, true) })
    const stop = s.api.startPrivacyRegion()
    await flush()
    assert.equal(s.api.hasConsent('analytics'), true)
    assert.equal(s.api.hasConsent('marketing'), false)
    s.api.savePrivacy(true, true)
    assert.equal(s.api.parsePrivacy(s.api.privacySnapshot()).marketing, false)
    stop()
  }
})

test('rejecting US automatic tracking saves opt-out and reloads to unload vendor scripts', () => {
  const s = setup()
  s.api.setPrivacyRegion('us-opt-out')
  s.api.savePrivacy(false, false)
  assert.equal(s.api.hasConsent('analytics'), false)
  assert.equal(s.api.hasConsent('marketing'), false)
  assert.equal(s.reloads(), 1)
  assert.match(s.writes[0], /Max-Age=345[0-9]+/)
})

test('explicit acceptance enables opt-in regions and later withdrawal unloads tracking', () => {
  const s = setup()
  s.api.setPrivacyRegion('opt-in')
  s.api.savePrivacy(true, true)
  assert.equal(s.api.hasConsent('marketing'), true)
  assert.equal(s.api.hasExplicitConsent('marketing'), true)
  assert.equal(s.reloads(), 0)
  s.api.savePrivacy(true, false)
  assert.equal(s.api.hasConsent('analytics'), true)
  assert.equal(s.api.hasConsent('marketing'), false)
  assert.equal(s.reloads(), 1)
})

test('opt-outs last 400 days; acceptance expires at 180; migration preserves choice date', async () => {
  const s = setup({ saved: choice(false, false, 200) })
  const updated = s.api.parsePrivacy(s.api.privacySnapshot()).updated
  const stop = s.api.startPrivacyRegion()
  await flush()
  assert.equal(s.api.hasConsent('marketing'), false)
  assert.equal(s.api.parsePrivacy(s.api.privacySnapshot()).updated, updated)
  assert.equal(s.api.parsePrivacy(JSON.stringify(choice(true, true, 200))), null)
  assert.equal(s.api.parsePrivacy(JSON.stringify(choice(false, false, 401))), null)
  stop()
})

test('regional permission wakes current product tracking once and does not replay after rejection', () => {
  const s = setup(), kl = {}
  runInNewContext(compiled('lib/klaviyo.ts'), {
    ...s.context, exports: kl, process: { env: {} }, URL,
    require: name => name === './privacy' ? s.api : { standardCheckoutUrl: value => value },
  })
  const stop = kl.observeKlaviyoProduct({ id: 'gid://shopify/Product/123', name: 'Test product', url: '/shop', price: 1 })
  assert.equal(s.window._klOnsite, undefined)
  s.api.setPrivacyRegion('us-opt-out')
  assert.equal(s.window._klOnsite.length, 1)
  s.api.setPrivacyRegion('us-opt-out')
  assert.equal(s.window._klOnsite.length, 1)
  s.api.savePrivacy(false, false)
  assert.equal(kl.klTrack('Added to Cart', {}), false)
  assert.equal(s.window._klOnsite.length, 1)
  stop()
})

test('Alia is not sent an analytics consent message for a US regional allowance', () => {
  const s = setup(), alia = {}
  const events = new EventTarget()
  s.document.addEventListener = events.addEventListener.bind(events)
  s.document.removeEventListener = events.removeEventListener.bind(events)
  s.document.documentElement = { dataset: {} }
  s.document.querySelector = () => null
  runInNewContext(compiled('lib/alia-popup.ts'), {
    ...s.context, exports: alia, process: { env: {} }, require: () => s.api,
    sessionStorage: { getItem: () => null, setItem() {} },
  })
  const stop = alia.observeAliaPopup(() => {})
  s.api.setPrivacyRegion('us-opt-out')
  assert.equal(s.window.alia, undefined)
  assert.equal(s.document.documentElement.dataset.motionMarketingConsent, 'false')
  s.api.savePrivacy(true, true)
  assert.equal(s.window.alia[0].type, 'enableAnalyticsTracking')
  assert.equal(s.document.documentElement.dataset.motionMarketingConsent, 'true')
  stop()
})

test('region endpoint trusts Vercel country only and never caches a visitor policy', async () => {
  for (const [vercel, country, mode] of [['1', 'US', 'us-opt-out'], ['1', 'GB', 'opt-in'], ['1', 'DE', 'opt-in'], ['1', '', 'opt-in'], ['', 'US', 'opt-in']]) {
    const route = {}
    runInNewContext(routeSource, { exports: route, Response, process: { env: { VERCEL: vercel } } })
    const response = route.GET(new Request('https://example.invalid/api/privacy-region?country=US', { headers: { 'x-vercel-ip-country': country, 'sec-gpc': '1' } }))
    assert.deepEqual(await response.json(), { mode, gpc: true })
    for (const name of ['cache-control', 'cdn-cache-control', 'vercel-cdn-cache-control']) assert.match(response.headers.get(name), /no-store/)
    assert.equal(response.headers.get('set-cookie'), null)
  }
})
