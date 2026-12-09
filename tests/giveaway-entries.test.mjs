import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

const require = createRequire(import.meta.url)
const source = ts.transpileModule(readFileSync(new URL('../app/api/giveaway/entries/route.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText

function setup({configured = true, entrant = null, hits = 1, mailOk = true, dbError = false} = {}) {
  const sent = [], lookups = [], queries = []
  const exports = {}
  runInNewContext(source, {
    exports, URL, AbortSignal,
    process: {env: configured ? {RESEND_API_KEY:'test-only', GIVEAWAY_EMAIL_FROM:'MOTION <test@example.invalid>'} : {}},
    require: name => name === 'next/server' ? {NextResponse:{json:(body, init) => Response.json(body, init)}}
      : name === '@/lib/giveaway-db' ? {
        dbReady: () => configured,
        getEntrant: async email => {lookups.push(email); return entrant},
        sql: async (strings) => {queries.push(strings.join('')); if(dbError) throw new Error('test database failure'); return [{hits}]},
      } : require(name),
    fetch: async (url, init) => {sent.push({url, body:JSON.parse(init.body)}); return {ok:mailOk}},
  })
  return {route:exports, sent, lookups, queries}
}
const request = (email = 'CUSTOMER@EXAMPLE.INVALID', origin) => new Request('https://motion-urus.vercel.app/api/giveaway/entries', {
  method:'POST', headers: {'Content-Type':'application/json', ...(origin ? {origin} : {})}, body:JSON.stringify({email}),
})

test('GET never exposes totals or looks up a customer', async () => {
  const {route, lookups, sent} = setup({entrant:{entries:999,spend:99}})
  const response = await route.GET()
  assert.equal(response.status,405)
  assert.equal(response.headers.get('cache-control'),'no-store')
  assert.equal(response.headers.get('allow'),'POST')
  assert.equal('entries' in await response.json(),false)
  assert.equal(lookups.length,0)
  assert.equal(sent.length,0)
})

test('invalid and cross-origin requests cannot send emails', async () => {
  const {route,sent} = setup()
  assert.equal((await route.POST(request('bad'))).status,400)
  assert.equal((await route.POST(request('a@example.invalid','https://other.example'))).status,403)
  assert.equal((await route.POST(new Request('https://motion-urus.vercel.app/api/giveaway/entries',{method:'POST',body:'not JSON'}))).status,400)
  assert.equal(sent.length,0)
})

test('missing services and provider failures never report success', async () => {
  for (const options of [{configured:false},{mailOk:false},{dbError:true}]) {
    const {route} = setup(options)
    const response = await route.POST(request())
    assert.equal(response.status,503)
    assert.equal((await response.json()).ok,false)
  }
})

test('existing and unknown emails receive the same public response; totals stay in the email', async () => {
  const responses = []
  for (const entrant of [null,{entries:1450,spend:290,orders:2}]) {
    const {route,sent,lookups} = setup({entrant})
    const response = await route.POST(request())
    assert.equal(response.status,200)
    responses.push(await response.json())
    assert.deepEqual(lookups,['customer@example.invalid'])
    assert.equal(sent.length,1)
    assert.deepEqual(sent[0].body.to,['customer@example.invalid'])
    assert.equal(sent[0].body.reply_to,'info@motionbrand.com')
    assert.equal(sent[0].body.text.includes('1,450'),!!entrant)
    assert.equal(sent[0].body.text.includes('290'),false)
  }
  assert.deepEqual(responses,[{ok:true},{ok:true}])
})

test('shared rate limit stops requests before customer lookup or email delivery', async () => {
  const {route,sent,lookups} = setup({hits:4})
  assert.equal((await route.POST(request())).status,429)
  assert.equal(sent.length,0)
  assert.equal(lookups.length,0)
})
