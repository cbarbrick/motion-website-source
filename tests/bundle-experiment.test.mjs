import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
const source = ts.transpileModule(readFileSync(new URL('../lib/bundle-experiment.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
function setup({ enabled = true, consent = true, blocked = false, bucket = 0 } = {}) {
  const exports = {}, values = new Map(); let calls = 0
  runInNewContext(source, { exports, process: { env: { NEXT_PUBLIC_BUNDLE_EXPERIMENT: String(enabled) } }, window: {}, Uint32Array,
    require: () => ({ hasConsent: () => consent }),
    crypto: { getRandomValues: array => { calls++; array[0] = bucket; return array } },
    sessionStorage: { getItem: key => { if (blocked) throw Error('blocked'); return values.get(key) }, setItem: (key, value) => values.set(key, value) },
  })
  return { api: exports, values, randomCalls: () => calls }
}
test('experiment has an exact 50/50 boundary', () => {
  const { api } = setup()
  assert.equal(api.variantForBucket(0), 'control')
  assert.equal(api.variantForBucket(0x7fffffff), 'control')
  assert.equal(api.variantForBucket(0x80000000), 'larger')
  assert.equal(api.variantForBucket(0xffffffff), 'larger')
  assert.throws(() => api.variantForBucket(-1))
})
test('enabled consenting session stays in its original group and carries only group labels to orders', () => {
  const { api, randomCalls } = setup({ bucket: 0xffffffff })
  assert.equal(api.assignBundleVariant(), 'larger')
  assert.equal(api.assignBundleVariant(), 'larger')
  assert.equal(randomCalls(), 1)
  assert.equal(api.bundleExperimentAttributes().length, 2)
  assert.equal(api.bundleExperimentAttributes()[1].value, 'larger')
})
test('disabled tests, rejected consent and blocked storage do not enroll a session', () => {
  for (const options of [{ enabled: false }, { consent: false }, { blocked: true }]) {
    const { api, values } = setup(options)
    assert.equal(api.assignBundleVariant(), null)
    assert.equal(api.bundleExperimentAttributes().length, 0)
    assert.equal(values.size, 0)
  }
})
