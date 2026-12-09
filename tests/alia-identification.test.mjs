import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

const source = ts.transpileModule(readFileSync(new URL('../lib/alia-identification.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText
function setup() {
  const document = new EventTarget(), window = Object.assign(new EventTarget(), { location: { pathname: '/' } })
  const calls = [], exports = {}
  let allowed = false, gpc = false, choice = null
  runInNewContext(source, { exports, document, window,
    require: name => name === './klaviyo' ? { klIdentify: value => { calls.push(value); return true } } : {
      CONSENT_EVENT: 'motion:privacy-change', hasConsent: () => allowed && !gpc,
      globalPrivacyControl: () => gpc, privacySnapshot: () => choice, parsePrivacy: value => value,
      privatePath: path => path.startsWith('/account'),
    },
  })
  const stop = exports.observeAliaIdentification()
  return { calls, stop, window,
    signup: email => document.dispatchEvent(new CustomEvent('alia:signup', { detail: { email } })),
    unresolved: () => window.dispatchEvent(new Event('motion:privacy-change')),
    consent: (value, signal = false) => { allowed = value; gpc = signal; choice = { marketing: value }; window.dispatchEvent(new Event('motion:privacy-change')) },
  }
}
test('Alia signup waits for separate marketing consent and identifies once', () => {
  const s = setup()
  s.signup(' Customer@example.invalid ')
  s.unresolved()
  assert.equal(s.calls.length, 0)
  s.consent(true)
  assert.equal(s.calls[0].email, 'customer@example.invalid')
  s.consent(true); s.signup('customer@example.invalid')
  assert.equal(s.calls.length, 1)
})
test('rejecting or enabling GPC discards a pending Alia identity', () => {
  for (const gpc of [false, true]) {
    const s = setup(); s.signup('customer@example.invalid'); s.consent(gpc, gpc); s.consent(true)
    assert.equal(s.calls.length, 0)
  }
})
test('Alia signup with existing permission identifies immediately but ignores malformed or SMS-only events', () => {
  const s = setup(); s.consent(true)
  for (const email of [undefined, null, 123, 'bad', 'a'.repeat(255) + '@example.invalid']) s.signup(email)
  assert.equal(s.calls.length, 0)
  s.signup('customer@example.invalid')
  assert.equal(s.calls.length, 1)
})
test('private pages and disposed Alia observers never identify', () => {
  const s = setup(); s.consent(true); s.window.location.pathname = '/account'; s.signup('private@example.invalid')
  assert.equal(s.calls.length, 0)
  s.stop(); s.window.location.pathname = '/'; s.signup('new@example.invalid'); s.consent(true)
  assert.equal(s.calls.length, 0)
})
