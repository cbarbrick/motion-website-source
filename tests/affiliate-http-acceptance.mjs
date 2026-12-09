// Run only with start-affiliate-sandbox.mjs. All records are fictional, transport stays on loopback.
import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
import {createHmac} from 'node:crypto'
const f=JSON.parse(await readFile('/tmp/motion-affiliate-fixture.json','utf8'))
const report=[]
const check=async(name,fn)=>{await fn();report.push(name);console.log('PASS',name)}
const query=async(query,params=[])=>{const r=await fetch(f.bridge+'/sql',{method:'POST',headers:{'x-fixture-key':f.key,'content-type':'application/json'},body:JSON.stringify({query,params})});const j=await r.json();assert.equal(r.status,200,JSON.stringify(j));return j}
const request=(path,{body,cookie='',headers={},method=body===undefined?'GET':'POST'}={})=>fetch(f.base+path,{method,redirect:'manual',headers:{origin:f.base,host:new URL(f.base).host,'sec-fetch-site':'same-origin','content-type':'application/json',...(cookie?{cookie}:{}),...headers},...(body!==undefined?{body:JSON.stringify(body)}:{})})
const login=async(email,admin=false)=>{
 const route=admin?'/api/hq/login':'/api/affiliate/login'
 assert.equal((await request(route+'/request',{body:{email}})).status,200)
 const out=await (await fetch(f.bridge+'/outbox',{headers:{'x-fixture-key':f.key}})).json()
 const code=out.filter(m=>m.to.includes(email)&&m.subject.includes('login code')).at(-1).subject.match(/^\d{6}/)[0]
 const r=await request(route+'/verify',{body:{email,code}});assert.equal(r.status,200)
 assert.match(r.headers.get('set-cookie'),/HttpOnly/i);assert.match(r.headers.get('set-cookie'),/SameSite=lax/i)
 return r.headers.get('set-cookie').split(';')[0]
}
const webhook=async(path,body,signed=true)=>{const raw=JSON.stringify(body);return fetch(f.base+path,{method:'POST',headers:{'content-type':'application/json','x-shopify-hmac-sha256':signed?createHmac('sha256',f.key).update(raw).digest('base64'):'bad'},body:raw})}
try {
 await check('private pages, contract downloads, exports and jobs deny unauthenticated access',async()=>{
  assert.equal((await request('/partners/sales')).status,307)
  for(const p of ['/api/affiliate/agreement','/api/affiliate/cron','/api/hq/export?type=payouts','/api/affiliate/admin/applications'])assert.equal((await request(p)).status,401,p)
 })
 await check('application rejects cross-site requests, missing consent and oversized payloads',async()=>{
  assert.equal((await request('/api/affiliate/apply',{body:{},headers:{origin:'https://evil.invalid'}})).status,403)
  assert.equal((await request('/api/affiliate/apply',{body:{firstName:'Test',lastName:'Other',email:'invalid@example.invalid',code:'INVALID',instagram:'test'}})).status,400)
  assert.equal((await request('/api/affiliate/apply',{body:{text:'x'.repeat(9000)}})).status,413)
 })
 const otherEmail=`other${Date.now()}@example.invalid`,otherCode=`T${Date.now()}`
 await check('second applicant is pending and duplicate applications are rejected',async()=>{
  const body={firstName:'Test',lastName:'Other',email:otherEmail,code:otherCode,instagram:'fictional',signature:'Test Other',applicationVersion:'motion-application-2026-11-19-v1',agree:true,adult:true,electronicConsent:true,extensionConsent:true}
  assert.equal((await request('/api/affiliate/apply',{body})).status,200)
  assert.equal((await request('/api/affiliate/apply',{body})).status,409)
 })
 const cookie=await login('athlete@example.invalid'),otherCookie=await login(otherEmail)
 const athlete=(await query("SELECT * FROM affiliates WHERE email='athlete@example.invalid'"))[0]
 await check('activated partners reach every dashboard section; pending accounts remain at review',async()=>{
  for(const p of ['/partners','/partners/links','/partners/sales','/partners/payouts','/partners/settings','/partners/resources','/partners/agreement']) {
   const r=await request(p,{cookie});assert.equal(r.status,200,p);const html=await r.text();assert.ok(!html.includes('Smaller balances roll over.'),p)
  }
  const pending=await request('/partners',{cookie:otherCookie});assert.equal(pending.status,307);assert.match(pending.headers.get('location'),/partners\/agreement/)
  for(const p of ['/partners/team','/partners/shop','/partners/blueprint']) assert.equal((await request(p,{cookie})).status,307)
 })
 await check('accounts cannot download or sign another partner agreement or change protected fields',async()=>{
  assert.equal((await request('/api/affiliate/agreement?id='+athlete.id,{cookie:otherCookie})).status,404)
  const hash=(await query('SELECT document_hash FROM affiliate_agreements WHERE affiliate_id=$1',[athlete.id]))[0].document_hash
  assert.equal((await request('/api/affiliate/agreement',{cookie:otherCookie,body:{id:athlete.id,hash,signature:'Test Athlete',agree:true,adult:true,electronicConsent:true,extensionConsent:true}})).status,400)
  assert.equal((await request('/api/affiliate/profile',{cookie:otherCookie,body:{id:athlete.id,phone:'TEST ONLY',custom_rate:99,status:'approved'}})).status,200)
  assert.equal((await query('SELECT phone FROM affiliates WHERE id=$1',[athlete.id]))[0].phone,athlete.phone)
  const other=(await query('SELECT status,custom_rate FROM affiliates WHERE email=$1',[otherEmail]))[0];assert.equal(other.status,'pending');assert.notEqual(Number(other.custom_rate),99)
 })
 await check('settings validate payment details, reject cross-site writes, and persist only to the owner',async()=>{
  assert.equal((await request('/api/affiliate/profile',{cookie,body:{payoutEmail:'bad',payoutMethod:'paypal'}})).status,400)
  assert.equal((await request('/api/affiliate/profile',{cookie,body:{payoutEmail:'test@example.invalid',payoutMethod:'crypto'}})).status,400)
  assert.equal((await request('/api/affiliate/profile',{cookie,body:{phone:'bad'},headers:{origin:'https://evil.invalid'}})).status,403)
  assert.equal((await request('/api/affiliate/profile',{cookie,body:{payoutEmail:'',payoutMethod:'paypal'}})).status,200)
  assert.equal((await query('SELECT payout_email FROM affiliates WHERE id=$1',[athlete.id]))[0].payout_email,null)
  assert.equal((await request('/api/affiliate/profile',{cookie,body:{payoutEmail:'payout@example.invalid',payoutMethod:'paypal',instagram:'@fictional_updated'}})).status,200)
 })
 let proof
 await check('referral link stays on the same site, sets a signed cookie and blocks external redirects',async()=>{
  const r=await request('/r/TESTATHLETE?to=/shop');assert.equal(r.status,307)
  assert.equal(new URL(r.headers.get('location'),f.base).href,f.base+'/shop')
  const cookies=r.headers.getSetCookie();assert.ok(cookies.some(c=>c.startsWith('motion_ref=TESTATHLETE')))
  proof=decodeURIComponent(cookies.find(c=>c.startsWith('motion_ref_proof=')).split(';')[0].split('=').slice(1).join('='))
  assert.ok(proof);assert.ok(!r.headers.get('location').includes('discount'))
  const external=await request('/r/TESTATHLETE?to=https://evil.invalid');assert.equal(new URL(external.headers.get('location'),f.base).origin,f.base)
 })
 const orderId=String(Date.now())
 const order={id:orderId,email:'returning_customer@example.invalid',created_at:new Date().toISOString(),source_name:'web',customer:{orders_count:8},subtotal_price:'118',note_attributes:[{name:'motion_ref',value:'TESTATHLETE'},{name:'motion_ref_proof',value:proof}],line_items:[{product_id:101,quantity:2,price:'10',discount_allocations:[{amount:'2'}],title:'Test pouch'},{product_id:101,quantity:1,price:'100',gift_card:true,title:'Gift card'}]}
 await check('signed order webhooks credit exactly 15% after discounts, exclude gift cards and deduplicate concurrent retries',async()=>{
  assert.equal((await webhook('/api/affiliate/webhook',order,false)).status,401)
  const results=await Promise.all(Array.from({length:4},async()=>{const r=await webhook('/api/affiliate/webhook',order);assert.equal(r.status,200);return r.json()}))
  assert.equal(results.filter(r=>r.credited).length,1)
  const rows=await query('SELECT * FROM affiliate_commissions WHERE shopify_order_id=$1',[orderId]);assert.equal(rows.length,1);assert.equal(Number(rows[0].basis_amount),18);assert.equal(Number(rows[0].amount),2.7);assert.equal(Number(rows[0].rate),15)
  assert.equal((await query('SELECT * FROM affiliate_customer_locks')).length,0)
 })
 await check('forged links, self-purchases, wholesale and subscription renewals do not earn',async()=>{
  const variants=[{note_attributes:[{name:'motion_ref',value:'TESTATHLETE'},{name:'motion_ref_proof',value:'fake'}]},{email:'athlete+extra@example.invalid'},{source_name:'subscription_contract'},{tags:'wholesale'}]
  for(const [i,fields] of variants.entries()){const r=await webhook('/api/affiliate/webhook',{...order,id:String(Number(orderId)+i+1),...fields});assert.equal(r.status,200);assert.equal((await r.json()).credited,false)}
 })
 await check('daily jobs hold missing tax forms and do not batch current-month commission',async()=>{
  assert.equal((await request('/api/affiliate/cron',{headers:{authorization:`Bearer ${f.key}`}})).status,200)
  assert.equal((await query('SELECT * FROM affiliate_payouts WHERE affiliate_id=$1',[athlete.id])).length,0)
  // Advance the accounting fixture to a closed month without moving the system clock.
  await query("UPDATE affiliate_commissions SET created_at=date_trunc('month',now())-interval '1 day' WHERE shopify_order_id=$1",[orderId])
  await request('/api/affiliate/cron',{headers:{authorization:`Bearer ${f.key}`}})
  assert.equal((await query('SELECT * FROM affiliate_payouts WHERE affiliate_id=$1',[athlete.id])).length,0)
  await query('UPDATE affiliates SET w9_on_file=true WHERE id=$1',[athlete.id])
 })
 await check('completed-month earnings below $25 batch once and stay unpaid',async()=>{
  for(let i=0;i<2;i++)assert.equal((await request('/api/affiliate/cron',{headers:{authorization:`Bearer ${f.key}`}})).status,200)
  const payouts=await query('SELECT * FROM affiliate_payouts WHERE affiliate_id=$1',[athlete.id]);assert.equal(payouts.length,1);assert.equal(Number(payouts[0].amount),2.7);assert.equal(payouts[0].status,'pending')
  assert.equal((await query('SELECT status FROM affiliate_commissions WHERE shopify_order_id=$1',[orderId]))[0].status,'queued')
 })
 await check('refund webhooks reduce queued payouts once and leave paid confirmation manual',async()=>{
  const refund={id:String(Number(orderId)+20),order_id:orderId,refund_line_items:[{subtotal:'4',line_item:{product_id:101,title:'Test pouch'}}]}
  assert.equal((await webhook('/api/affiliate/refund',refund,false)).status,401)
  for(let i=0;i<2;i++)assert.equal((await webhook('/api/affiliate/refund',refund)).status,200)
  const p=(await query('SELECT amount,status FROM affiliate_payouts WHERE affiliate_id=$1',[athlete.id]))[0];assert.equal(Number(p.amount),2.1);assert.equal(p.status,'pending')
 })
 await check('sign out invalidates the saved session on the server',async()=>{
  assert.equal((await request('/api/affiliate/logout',{method:'POST',cookie})).status,200)
  assert.equal((await request('/api/affiliate/agreement',{cookie})).status,401)
 })
 await writeFile(new URL('../docs/testing/http-acceptance.json',import.meta.url),JSON.stringify({at:new Date().toISOString(),environment:'isolated localhost; fictional accounts, captured emails, no money moved',passed:report},null,2))
 console.log(`${report.length} HTTP acceptance checks passed.`)
} catch(error) {console.error('FAILED after',report.length,'checks:',error);process.exitCode=1}
