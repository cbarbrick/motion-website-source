import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runInNewContext } from 'node:vm'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import ts from 'typescript'

// Render the actual shop component tree without browser effects. Commerce and
// analytics are deliberately unavailable: first paint must not depend on them.
const root = fileURLToPath(new URL('../', import.meta.url))
const nodeRequire = createRequire(import.meta.url)
const cache = new Map()
const deferred = new Set([
  'lib/shopify', 'lib/cart-session', 'lib/affiliate-ref', 'lib/klaviyo',
  'lib/commerce-events', 'lib/meta-pixel', 'lib/snap-pixel',
  'lib/cro-analytics', 'lib/bundle-experiment', 'components/Toast',
])
function load(name) {
  if (cache.has(name)) return cache.get(name)
  if (deferred.has(name)) return {}
  if (name === 'components/CustomerHelp') return { CustomerHelpButton: () => null }
  if (name === 'components/useBundleExperiment') return { useBundleExperiment: () => 'off' }
  const file = ['.tsx', '.ts'].map(ext => resolve(root, name + ext)).find(existsSync)
  assert.ok(file, `Missing component dependency: ${name}`)
  const exports = {}
  cache.set(name, exports)
  const code = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText
  runInNewContext(code, { exports, process: { env: {} }, require(specifier) {
    if (specifier === 'next/image') return { default: props => {
      const attributes = { ...props }
      for (const key of ['quality', 'priority', 'fill']) delete attributes[key]
      return createElement('img', attributes)
    } }
    if (specifier === 'next/link') return { default: props => createElement('a', props) }
    if (specifier.endsWith('.css')) return { default: new Proxy({}, { get: (_, key) => key }) }
    if (specifier.startsWith('@/')) return load(specifier.slice(2))
    if (specifier.startsWith('.')) return load(relative(root, resolve(dirname(file), specifier)))
    return nodeRequire(specifier)
  } }, { filename: file })
  return exports
}
const ShopExperience = load('components/ShopExperience').default
const renderShop = initialNow => renderToStaticMarkup(createElement(ShopExperience, {
  initialFlavor: 'Blue Raspberry', initialNow,
}))

test('the first shop render already includes its active campaign layout and correct prices', () => {
  const html = renderShop(Date.parse('2026-10-28T12:00:00Z'))
  assert.match(html, /aria-label="Estimated Urus entries"/)
  assert.match(html, /<b>1,250<\/b> estimated Urus entries/)
  assert.match(html, /10X entries: 50 per whole eligible \$1/)
  assert.equal((html.match(/est\. entries/g) ?? []).length, 4)
  assert.match(html, /id="shop-giveaway-title"/)
  assert.match(html, /\$25\.17/)
  assert.match(html, /\$29\.97/)
})

test('expired and not-yet-started campaigns do not appear in the first shop render', () => {
  for (const date of ['2026-09-01T12:00:00Z', '2026-11-13T12:00:00Z']) {
    const html = renderShop(Date.parse(date))
    assert.doesNotMatch(html, /aria-label="Estimated Urus entries"|est\. entries|id="shop-giveaway-title"/)
    assert.match(html, /\$25\.17/)
  }
})

test('each front-facing can starts with the current front artwork before the renderer loads', () => {
  const ProductSpin = load('components/ProductSpin').default
  for (const theme of ['blue', 'mint', 'mango']) {
    const html = renderToStaticMarkup(createElement(ProductSpin, {
      label: theme, theme, image: '/old-tilted-can.png', frontFacing: true, rotatable: false,
    }))
    const artwork = `${theme}-front`
    assert.match(html, new RegExp(`/campaign/can-textures/${artwork}.webp`))
    assert.match(html, /data-front-fallback="true"/)
    assert.doesNotMatch(html, /old-tilted-can/)
  }
  const label = renderToStaticMarkup(createElement(ProductSpin, {
    label: 'Mint', theme: 'mint', image: '/mint.png', frontFacing: true, view: 'label',
  }))
  assert.match(label, /can-textures\/back-motion-blue-v4.webp/)
  assert.doesNotMatch(label, /data-front-fallback/)
})
