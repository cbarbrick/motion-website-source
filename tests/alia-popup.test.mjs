import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

const source = ts.transpileModule(readFileSync(new URL('../lib/alia-popup.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText

function setup({ attempted = false, storageBlocked = false } = {}) {
  const document = new EventTarget(), window = new EventTarget(), phases = [], timers = new Map(), exports = {}
  const consent = { analytics: false, marketing: false, gpc: false }
  const storage = new Map(attempted ? [['motion_alia_prompt_v1', '1']] : [])
  let otherDialog = false, timerId = 0
  document.documentElement = { dataset: {} }
  document.querySelector = () => otherDialog ? {} : null
  runInNewContext(source, {
    exports, document, window, process: { env: {} },
    setTimeout: (fn, ms) => { const id = ++timerId; timers.set(id, { fn, ms }); return id },
    clearTimeout: id => timers.delete(id),
    sessionStorage: {
      getItem: key => { if (storageBlocked) throw Error('blocked'); return storage.get(key) },
      setItem: (key, value) => { if (storageBlocked) throw Error('blocked'); storage.set(key, value) },
    },
    require: () => ({
      CONSENT_EVENT: 'motion:privacy-change',
      hasExplicitConsent: category => consent[category] && !(category === 'marketing' && consent.gpc),
      privatePath: path => /^\/(account|support|partners|entries|checkout)(?:\/|$)/.test(path),
    }),
  })
  const stop = exports.observeAliaPopup(phase => phases.push(phase))
  return { api: exports, phases, document, window, consent, stop, storage, timers,
    event: name => document.dispatchEvent(new Event(`alia:${name}`)),
    changeConsent: () => window.dispatchEvent(new Event('motion:privacy-change')),
    otherDialog: () => { otherDialog = true },
    tick: () => { const pending = [...timers.values()]; timers.clear(); pending.forEach(({ fn }) => fn()) },
  }
}

test('popup appears before banner; signup leaves it open until Alia closes', () => {
  const s = setup()
  assert.deepEqual(s.phases, [])
  s.event('popupView')
  s.event('signup')
  s.tick()
  assert.deepEqual(s.phases, ['open'])
  assert.equal(s.window.alia, undefined, 'signup does not grant analytics consent')
  assert.equal(s.document.documentElement.dataset.motionMarketingConsent, 'false')
  s.event('popupClose')
  assert.deepEqual(s.phases, ['open', 'ready'])
  assert.equal(s.document.documentElement.dataset.motionAliaOpen, undefined)
  assert.equal(s.storage.get('motion_alia_prompt_v1'), '1')
})

test('blocked, slow, or nonmatching Alia releases the banner after a bounded wait', () => {
  const s = setup({ storageBlocked: true })
  assert.equal([...s.timers.values()][0].ms, 12000)
  s.tick()
  assert.deepEqual(s.phases, ['ready'])
  assert.equal(s.window.alia, undefined)
  // A late popup still hides the banner while it is actually visible.
  s.event('popupView'); s.event('popupClose')
  assert.deepEqual(s.phases, ['ready', 'open', 'ready'])
})

test('returning visitor does not repeatedly wait for a popup that was already attempted', () => {
  const s = setup({ attempted: true })
  assert.equal([...s.timers.values()][0].ms, 0)
  s.tick()
  assert.deepEqual(s.phases, ['ready'])
})

test('cookie settings always interrupts the popup and exposes choices', () => {
  const s = setup()
  s.event('popupView')
  s.window.dispatchEvent(new Event('motion:privacy-open'))
  assert.equal(s.window.alia[0].type, 'close')
  assert.deepEqual(s.phases, ['open', 'ready'])
})

test('script errors and an active shopping dialog never leave the banner suppressed', () => {
  const failed = setup()
  failed.window.dispatchEvent(new Event('motion:alia-error'))
  assert.deepEqual(failed.phases, ['ready'])
  const busy = setup()
  busy.otherDialog(); busy.event('popupView')
  assert.equal(busy.window.alia[0].type, 'close')
  assert.deepEqual(busy.phases, ['ready'])
})

test('only separate analytics consent enables Alia analytics; marketing obeys GPC', () => {
  const s = setup()
  s.consent.marketing = true; s.changeConsent()
  assert.equal(s.window.alia, undefined)
  assert.equal(s.document.documentElement.dataset.motionMarketingConsent, 'true')
  s.consent.analytics = true; s.changeConsent(); s.changeConsent()
  assert.equal(s.window.alia.length, 1)
  assert.equal(s.window.alia[0].type, 'enableAnalyticsTracking')
  s.consent.gpc = true; s.changeConsent()
  assert.equal(s.document.documentElement.dataset.motionMarketingConsent, 'false')
})

test('cleanup removes timers and event handlers, including under Strict Mode remount', () => {
  const s = setup()
  s.stop(); s.tick(); s.event('popupView'); s.changeConsent()
  assert.deepEqual(s.phases, [])
  assert.equal(s.document.documentElement.dataset.motionMarketingConsent, undefined)
  const stopAgain = s.api.observeAliaPopup(phase => s.phases.push(phase))
  s.event('popupView'); s.event('popupClose')
  assert.deepEqual(s.phases, ['open', 'ready'])
  stopAgain()
})

test('embed defaults off and excludes account, support, portal and legal routes', () => {
  const s = setup()
  assert.equal(s.api.ALIA_POPUP_READY, false)
  for (const path of ['/', '/shop', '/swag/hat', '/science']) assert.equal(s.api.canShowAliaPopup(path), true)
  for (const path of ['/account', '/support', '/partners', '/entries', '/checkout', '/privacy-policy', '/win/rules']) {
    assert.equal(s.api.canShowAliaPopup(path), false, path)
  }
})
