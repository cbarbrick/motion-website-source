import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { createHash, randomBytes } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'
import { createHttpSupportCodeStore, supportHttpStoreConfig } from '../lib/support-http-store.ts'
import { createSupportStoreHandler } from '../supabase/functions/motion-website-support-store/handler.ts'
import { createSupportEmailAuth } from '../lib/support-email-auth.ts'

const hash = () => randomBytes(32).toString('hex')
const origin = 'https://www.motionpouches.com'
const endpoint = 'https://test.supabase.co/functions/v1/motion-website-support-store'
const migration = new URL('../supabase/migrations/20261026183621_website_support_codes.sql', import.meta.url)

test('shared verification store enforces delivery, one-time codes, expiry, attempts, rate limits and private permissions', async t => {
  const db = new PGlite()
  await db.waitReady
  t.after(() => db.close())
  await db.exec('CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;')
  await db.exec(await readFile(migration, 'utf8'))
  const rpc = async (action, input) => (await db.query('SELECT public.motion_website_support_store($1,$2::jsonb) AS result', [action, JSON.stringify(input)])).rows[0].result
  const token = hash()
  const handler = createSupportStoreHandler({ tokenHash: createHash('sha256').update(token).digest('hex'), projectUrl: 'https://test.supabase.co', serviceKey: 'test-server-key' }, async (url, options) => {
    assert.equal(url, 'https://test.supabase.co/rest/v1/rpc/motion_website_support_store')
    assert.equal(options.headers.apikey, 'test-server-key')
    const { action, input } = JSON.parse(options.body)
    return Response.json(await rpc(action, input))
  })
  const store = createHttpSupportCodeStore({ url: endpoint, token }, (url, options) => handler(new Request(url, options)))
  const identity = hash(), id = hash(), codeHash = hash()
  const input = { emailHash: identity, id, codeHash, expires: Date.now()+600000, now: Date.now() }
  assert.equal(await store.reserve(input), true)
  assert.equal(await store.reserve(input), false)
  assert.equal(await store.consume(identity,id,codeHash,Date.now()), false, 'undelivered code cannot be used')
  await store.markDelivered(identity,id)
  const consumed = await Promise.all(Array.from({length:8},()=>store.consume(identity,id,codeHash,Date.now())))
  assert.equal(consumed.filter(Boolean).length, 1)
  const limitKey = hash()
  const limits = await Promise.all(Array.from({length:8},()=>store.limit(limitKey,3,60000,Date.now())))
  assert.equal(limits.filter(Boolean).length, 3)
  const locked = { ...input, emailHash: hash(), id: hash() }
  assert.equal(await store.reserve(locked), true)
  await store.markDelivered(locked.emailHash,locked.id)
  for(let i=0;i<5;i++) assert.equal(await store.consume(locked.emailHash,locked.id,hash(),Date.now()),false)
  assert.equal(await store.consume(locked.emailHash,locked.id,codeHash,Date.now()),false)
  const expired = { ...input, emailHash: hash(), id: hash() }
  await store.reserve(expired); await store.markDelivered(expired.emailHash,expired.id)
  await db.query('UPDATE motion_support.email_codes SET expires=0 WHERE email_hash=$1',[expired.emailHash])
  assert.equal(await store.consume(expired.emailHash,expired.id,codeHash,Date.now()),false)
  assert.equal((await handler(new Request(endpoint,{method:'POST',body:'{}'}))).status,401)
  assert.equal((await handler(new Request(endpoint,{method:'POST',headers:{Authorization:`Bearer ${hash()}`},body:'{}'}))).status,401)
  await db.exec('SET ROLE anon')
  await assert.rejects(rpc('limit',{keyHash:hash(),maximum:1,windowMs:1000}), /permission denied/)
  await assert.rejects(db.query('SELECT * FROM motion_support.email_codes'), /permission denied/)
  await db.exec('RESET ROLE; SET ROLE authenticated')
  await assert.rejects(rpc('limit',{keyHash:hash(),maximum:1,windowMs:1000}), /permission denied/)
  await db.exec('RESET ROLE; SET ROLE service_role')
  assert.equal((await rpc('limit',{keyHash:hash(),maximum:1,windowMs:1000})).allowed,true)
  await db.exec('RESET ROLE')

  let deliveredCode
  const auth = createSupportEmailAuth({ key:randomBytes(32), store:async()=>store, send:async(email,code)=>{
    assert.equal(email,'customer@example.test');deliveredCode=code;return true
  }})
  const req=(action,body,cookie='')=>new Request(`${origin}/api/support/auth/${action}`,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Cookie:cookie},body:JSON.stringify(body)})
  const sent=await auth.requestCode(req('request-code',{email:'customer@example.test'}))
  assert.equal(sent.status,200)
  const challenge=sent.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ')
  const verified=await auth.verifyCode(req('verify-code',{code:deliveredCode},challenge))
  assert.equal(verified.status,200)
  const cookie=verified.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ')
  assert.equal(await auth.sessionEmail(req('session',{},cookie)),'customer@example.test')
  assert.equal((await auth.verifyCode(req('verify-code',{code:deliveredCode},challenge))).status,400)
  assert.doesNotMatch(JSON.stringify((await db.query('SELECT * FROM motion_support.email_codes')).rows),/customer@example/)
})

test('shared store fails closed on upstream errors and rejects unsafe configuration', async t => {
  const token=hash()
  await assert.rejects(createHttpSupportCodeStore({url:endpoint,token},async()=>new Response('',{status:503})).limit(hash(),1,60000,Date.now()))
  await assert.rejects(createHttpSupportCodeStore({url:endpoint,token},async()=>Response.json({ok:true})).limit(hash(),1,60000,Date.now()))
  const previous=[process.env.SUPPORT_CODE_STORE_URL,process.env.SUPPORT_CODE_STORE_TOKEN]
  t.after(()=>{for(const [i,key] of ['SUPPORT_CODE_STORE_URL','SUPPORT_CODE_STORE_TOKEN'].entries()) {
    if(previous[i]===undefined)delete process.env[key];else process.env[key]=previous[i]
  }})
  process.env.SUPPORT_CODE_STORE_URL=endpoint;process.env.SUPPORT_CODE_STORE_TOKEN=token
  assert.ok(supportHttpStoreConfig())
  process.env.SUPPORT_CODE_STORE_URL='http://test.supabase.co/functions/v1/motion-website-support-store'
  assert.equal(supportHttpStoreConfig(),null)
})
