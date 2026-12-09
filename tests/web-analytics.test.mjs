import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

function setup({ consent = true, marketing = false, path = '/shop', search = '?gclid=Test-Click_123&gbraid=Test-Braid_456&wbraid=Test-Web_789&utm_source=google&utm_medium=cpc&utm_campaign=urus&utm_id=fall-2026&utm_content=ad.1&utm_term=energy+pouches&email=private@example.invalid&token=secret' } = {}) {
  const scripts = [], cookies = [], browser = { location: { origin: 'https://motionpouches.com', pathname: path, search }, dispatchEvent() {} }
  let cookie = `motion_privacy_v1=${encodeURIComponent(JSON.stringify({ version: 1, analytics: consent, marketing, updated: Date.now() }))}; _clck=test; _clsk=test; _ga=test`
  const document = {
    title: 'Shop MOTION', referrer: 'https://example.com/secret?email=private@example.invalid',
    createElement: () => ({}), head: { appendChild: script => scripts.push(script) },
    get cookie() { return cookie }, set cookie(value) { cookies.push(value); if (value.startsWith('motion_privacy_v1=')) cookie = value.split(';')[0] + '; _clck=test; _clsk=test; _ga=test' },
  }
  let reloads = 0
  const location = { protocol: 'https:', hostname: 'motionpouches.com', reload() { reloads++ } }
  const modules = {}
  function load(name) {
    if (modules[name]) return modules[name]
    const exports = modules[name] = {}
    const source = ts.transpileModule(readFileSync(new URL(`../lib/${name}.ts`, import.meta.url), 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText
    runInNewContext(source, { exports, require: name => load(name.replace('./', '')), window: browser, document, location, URL, URLSearchParams, Event, navigator: {} })
    return exports
  }
  load('privacy').setPrivacyRegion('opt-in')
  return { api: load('web-analytics'), clarity: load('clarity'), privacy: load('privacy'), browser, scripts, cookies, reloads: () => reloads }
}
const calls = browser => (browser.dataLayer || []).map(call => Array.from(call))

test('no scripts or events without analytics consent, invalid IDs or on private routes', () => {
  for (const options of [{ consent: false }, ...['/account', '/entries', '/partners/login', '/partners-hq', '/giveaway-hq', '/support', '/checkout'].map(path => ({ path }))]) {
    const { api, clarity, browser, scripts } = setup(options)
    api.googlePageView('G-TEST123', browser.location.pathname)
    clarity.startClarity('test12345', browser.location.pathname)
    assert.equal(calls(browser).length, 0)
    assert.equal(scripts.length, 0)
  }
  const { api, clarity, scripts, browser } = setup()
  api.googlePageView("G-123';bad", '/shop')
  clarity.startClarity('https://bad.invalid', '/shop')
  assert.equal(calls(browser).length + scripts.length, 0)
})

test('GA queues the initial pageview before SDK load, avoids duplicates, and updates route context', () => {
  const { api, browser } = setup()
  api.googlePageView('G-TEST123', '/shop')
  api.googlePageView('G-TEST123', '/shop')
  browser.location.search = ''
  api.googlePageView('G-TEST123', '/capsules')
  const events = calls(browser).filter(call => call[1] === 'page_view')
  const landingPage = 'https://motionpouches.com/shop?gclid=Test-Click_123&gbraid=Test-Braid_456&wbraid=Test-Web_789&utm_source=google&utm_medium=cpc&utm_campaign=urus&utm_id=fall-2026&utm_content=ad.1&utm_term=energy+pouches'
  assert.equal(events.length, 2)
  assert.equal(events[0][2].page_location, landingPage)
  assert.equal(events[1][2].page_location, 'https://motionpouches.com/capsules')
  assert.equal(events[1][2].page_referrer, landingPage)
  const config = calls(browser).find(call => call[0] === 'config')[2]
  assert.equal(config.page_location, landingPage)
  assert.equal(calls(browser).find(call => call[0] === 'set')[1].page_location, landingPage)
  assert.equal(config.send_page_view, false)
  assert.equal(config.campaign_source, 'google')
  assert.equal(config.campaign_name, 'urus')
  assert.equal(config.allow_ad_personalization_signals, false)
  assert.equal(JSON.stringify(calls(browser)).includes('private@example.invalid'), false)
  assert.equal(JSON.stringify(calls(browser)).includes('secret'), false)
  assert.equal(JSON.stringify(calls(browser)).includes('/secret'), false)
  api.stopGoogleAnalytics('G-TEST123')
  assert.equal(browser['ga-disable-G-TEST123'], true)
  api.googlePageView('G-TEST123', '/shop')
  assert.equal(browser['ga-disable-G-TEST123'], false)
  assert.equal(calls(browser).filter(call => call[1] === 'page_view').length, 3)
})

test('GA page locations reject invalid and oversized tracking values without leaving an empty query', () => {
  for (const search of [
    '',
    '?email=private%40example.invalid&token=secret',
    '?gclid=&gbraid=bad%2Fvalue&wbraid=bad%0Avalue&utm_source=private%40example.invalid&utm_campaign=' + 'a'.repeat(201),
  ]) {
    const { api, browser } = setup({ search })
    api.googlePageView('G-TEST123', '/shop')
    assert.equal(calls(browser).find(call => call[1] === 'page_view')[2].page_location, 'https://motionpouches.com/shop')
  }
  const search = '?gclid=' + 'a'.repeat(200) + '&utm_campaign=Fall%20Sale&utm_medium=bad%26value&token=secret'
  const { api, browser } = setup({ search })
  api.googlePageView('G-TEST123', '/shop')
  assert.equal(calls(browser).find(call => call[1] === 'page_view')[2].page_location, 'https://motionpouches.com/shop?gclid=' + 'a'.repeat(200) + '&utm_campaign=Fall+Sale')
})

test('Google Ads needs marketing consent, a valid ID and a public route', () => {
  for (const options of [{ marketing: false }, { marketing: true, path: '/account' }]) {
    const { api, browser } = setup(options)
    api.googleAdsPageView('AW-123456', browser.location.pathname)
    assert.equal(calls(browser).length, 0)
  }
  const { api, browser } = setup({ marketing: true })
  api.googleAdsPageView("AW-123';bad", '/shop')
  assert.equal(calls(browser).length, 0)
})

test('Google Ads grants ad consent, sends one pageview per route and survives a later GA default', () => {
  const { api, browser } = setup({ marketing: true })
  api.googleAdsPageView('AW-123456', '/shop')
  api.googleAdsPageView('AW-123456', '/shop')
  api.googleAdsPageView('AW-123456', '/capsules')
  const views = calls(browser).filter(call => call[1] === 'page_view' && call[2].send_to === 'AW-123456')
  assert.equal(views.length, 2)
  assert.equal(calls(browser).find(call => call[0] === 'config')[2].send_page_view, false)
  api.googlePageView('G-TEST123', '/capsules')
  const consent = calls(browser).filter(call => call[0] === 'consent')
  assert.equal(JSON.stringify(consent.map(call => [call[1], call[2].ad_storage])), '[["update","granted"],["default","denied"],["update","granted"]]')
  api.stopGoogleAds('AW-123456')
  assert.equal(calls(browser).at(-1)[2].ad_storage, 'denied')
})

test('Clarity loads once, denies ad storage, queues stop while loading, and resumes after a private route', () => {
  const { clarity, browser, scripts } = setup()
  clarity.startClarity('test12345', '/shop')
  clarity.startClarity('test12345', '/shop')
  assert.equal(scripts.length, 1)
  assert.equal(scripts[0].src, 'https://www.clarity.ms/tag/test12345')
  assert.equal(browser.clarity.q[0][1].ad_Storage, 'denied')
  assert.equal(browser.clarity.q[0][1].analytics_Storage, 'granted')
  clarity.stopClarity()
  assert.equal(browser.clarity.q.at(-1)[0], 'stop')
  clarity.startClarity('test12345', '/account')
  assert.equal(browser.clarity.q.at(-1)[0], 'stop')
  clarity.startClarity('test12345', '/shop')
  assert.equal(browser.clarity.q.at(-1)[0], 'start')
  assert.equal(scripts.length, 1)
})

test('withdrawal expires GA and Clarity cookies and reloads to unload tracking', () => {
  const { privacy, cookies, reloads } = setup()
  privacy.savePrivacy(false, false)
  for (const name of ['_ga', '_clck', '_clsk']) assert.ok(cookies.some(cookie => cookie.startsWith(`${name}=; Max-Age=0`)))
  assert.equal(reloads(), 1)
})

test('campaign fields allow only bounded campaign labels and never arbitrary URL fields', () => {
  const { api } = setup()
  assert.equal(JSON.stringify(api.campaignParameters('?utm_source=private%40example.com&email=private&token=secret')), '{}')
  assert.equal(api.safeReferrer('javascript:alert(1)'), '')
})
