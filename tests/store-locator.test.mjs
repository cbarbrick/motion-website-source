import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

function load(file, globals = {}) {
  const exports = {}
  const source = ts.transpileModule(readFileSync(new URL(file, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  runInNewContext(source, { exports, AbortSignal, ...globals })
  return exports
}
const stores = load('../lib/stores.ts')
const api = load('../lib/store-locator.ts', { require: () => stores })

test('directory search handles punctuation, cities, full states, and short state codes accurately', () => {
  assert.ok(api.matchStores(stores.STORES, "IAN’S market").some(s => s.city === 'Piney Flats'))
  const duluth = api.matchStores(stores.STORES, 'Duluth, MN')
  assert.ok(duluth.length > 5)
  assert.ok(duluth.every(s => s.city === 'Duluth' && s.state === 'MN'))
  assert.ok(api.matchStores(stores.STORES, 'Tennessee').every(s => s.state === 'TN'))
  assert.ok(api.matchStores(stores.STORES, 'TN').every(s => s.state === 'TN'))
  assert.equal(api.matchStores(stores.STORES, 'Atlantis').length, 0)
  assert.equal(api.matchStores(stores.STORES, '!!!').length, 0)
})

test('ranking keeps every retailer, uses real distances, and leaves the original directory untouched', () => {
  const before = stores.STORES.map(api.storeKey).join()
  const origin = { lat: 36.347, lng: -82.359, label: 'Johnson City' }
  const ranked = api.rankStores(stores.STORES, origin)
  assert.equal(ranked[0].store.name, 'Buds Tobacco & Vape')
  assert.equal(ranked[0].miles, 0)
  assert.equal(ranked.length, stores.STORES.length)
  assert.ok(ranked.every((item, i) => i === 0 || item.miles >= ranked[i - 1].miles))
  assert.equal(stores.STORES.map(api.storeKey).join(), before)
  assert.ok(api.rankStores(stores.STORES, null).every(item => item.miles === null))
})

test('ZIP lookup caches successes, validates coordinates, and does not cache errors', async () => {
  let calls = 0
  let payload = { places: [{ latitude: '36.347', longitude: '-82.359', 'place name': 'Johnson City', 'state abbreviation': 'TN' }] }
  let status = 200
  const lookup = load('../lib/store-locator.ts', { require: () => stores, fetch: async (url, options) => {
    calls++
    assert.match(url, /^https:\/\/api\.zippopotam\.us\/us\/\d{5}$/)
    assert.ok(options.signal)
    return { ok: status === 200, status, json: async () => payload }
  } })
  assert.equal(await lookup.lookupZip('123'), null)
  assert.equal(calls, 0)
  assert.equal((await lookup.lookupZip('37601')).label, 'Johnson City, TN 37601')
  await lookup.lookupZip('37601')
  assert.equal(calls, 1)
  status = 404
  assert.equal(await lookup.lookupZip('00000'), null)
  status = 503
  await assert.rejects(lookup.lookupZip('00000'), /unavailable/)
  status = 200
  for (const latitude of ['NaN', '100', '', null]) {
    payload = { places: [{ latitude, longitude: '-82.359' }] }
    assert.equal(await lookup.lookupZip('00000'), null)
  }
})

test('retailer keys are unique and corrected Minnesota pins no longer point to other states', () => {
  assert.equal(new Set(stores.STORES.map(api.storeKey)).size, stores.STORES.length)
  for (const store of stores.STORES.filter(s => s.city === 'Virginia')) {
    assert.equal(store.zip, '55792')
    assert.ok(store.lat > 47 && store.lat < 48)
    assert.ok(store.lng < -92 && store.lng > -93)
  }
  for (const store of stores.STORES.filter(s => s.city === 'Walker')) {
    assert.equal(store.zip, '56484')
    assert.ok(store.lat > 47 && store.lng < -94)
  }
  assert.ok(stores.STORES.filter(s => s.city === 'Superior').every(s => s.state === 'WI'))
  const destination = new URL(stores.directionsUrl(stores.STORES[0])).searchParams.get('destination')
  assert.ok(destination.includes('Buds Tobacco & Vape'))
  assert.ok(destination.includes('2977 N Roan St'))
})
