import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import { ATHLETES } from '../lib/community.ts'
import { athleteLandingContent, athleteLandingPath } from '../lib/athlete-landings.ts'
import { athleteReferralForPath, athleteLandingForCode } from '../lib/athlete-referrals.ts'
const source = ts.transpileModule(readFileSync(new URL('../lib/referral-code.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText
function resolve(path, cookie = '') {
  const exports = {}
  runInNewContext(source, { exports, document: { cookie }, location: { pathname: path } })
  return exports.getRefCode()
}
test('only the exact Brendan landing page supplies ALLIN', () => {
  assert.equal(resolve('/brendan-allen'), 'ALLIN')
  assert.equal(resolve('/brendan-allen/'), 'ALLIN')
  for (const path of ['/', '/shop', '/swag', '/capsules', '/brendan-allen-other']) {
    assert.equal(resolve(path), null)
    assert.equal(resolve(path, 'motion_ref=ALLIN'), null)
    assert.equal(resolve(path, 'motion_ref=allin'), null)
  }
})
test('other affiliates retain their existing referral attribution', () => {
  assert.equal(resolve('/shop', 'motion_ref=steve'), 'STEVE')
  assert.equal(resolve('/shop', 'motion_ref=creator'), 'CREATOR')
  assert.equal(resolve('/shop', 'motion_ref=%E0%A4%A'), null)
})

test('athlete display codes leave link attribution and checkout referral resolution unchanged', () => {
  for (const athlete of ATHLETES.filter(a => a.slug !== 'brendan-allen')) {
    const { referralOffer } = athleteLandingContent(athlete)
    const path = athleteLandingPath(athlete.slug)
    assert.ok(referralOffer.code)
    assert.equal(referralOffer.displayOnly, true)
    assert.equal(resolve(path), null)
    assert.equal(resolve(path, 'motion_ref=existing_partner'), 'EXISTING_PARTNER')
    assert.equal(athleteReferralForPath(path), undefined)
    assert.equal(athleteLandingForCode(referralOffer.code), undefined)
  }
})
