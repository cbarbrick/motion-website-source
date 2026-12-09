// Isolated loopback fixture only. Fictional accounts, nonbinding signatures, captured mail.
import assert from 'node:assert/strict'
import {readFile,writeFile,copyFile} from 'node:fs/promises'
import {createHash,createHmac} from 'node:crypto'
import {STANDARD_TERMS,STANDARD_VERSION,STANDARD_SOURCE} from '../lib/standard-affiliate-terms.ts'
import {PARTNERSHIP_DOCUMENT} from '../lib/partnership-acknowledgment.ts'
const f=JSON.parse(await readFile('/tmp/motion-affiliate-fixture.json','utf8'))
assert.match(f.base,/^http:\/\/127\.0\.0\.1:/)
await copyFile(new URL('../lib/standard-affiliate-terms.ts',import.meta.url),f.dir+'/lib/standard-affiliate-terms.ts')
const passed=[]
const check=async(name,fn)=>{await fn();passed.push(name);console.log('PASS',name)}
const query=async(query,params=[])=>{const r=await fetch(f.bridge+'/sql',{method:'POST',headers:{'x-fixture-key':f.key,'content-type':'application/json'},body:JSON.stringify({query,params})});assert.equal(r.status,200);return r.json()}
const req=(p,{body,cookie='',headers={}}={})=>fetch(f.base+p,{redirect:'manual',method:body===undefined?'GET':'POST',headers:{origin:f.base,host:new URL(f.base).host,'sec-fetch-site':'same-origin','content-type':'application/json',...(cookie?{cookie}:{}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})})
const outbox=async()=>(await fetch(f.bridge+'/outbox',{headers:{'x-fixture-key':f.key}})).json()
const login=async(email)=>{assert.equal((await req('/api/affiliate/login/request',{body:{email}})).status,200);const m=(await outbox()).filter(m=>m.to.includes(email)&&m.subject.includes('login code')).at(-1);assert.ok(m);const r=await req('/api/affiliate/login/verify',{body:{email,code:m.subject.slice(0,6)}});assert.equal(r.status,200);assert.match(r.headers.get('set-cookie'),/HttpOnly/);return r.headers.get('set-cookie').split(';')[0]}
const email='automatic@example.invalid',code='AUTOMATICTEST'
const body={partnershipAcknowledged:true,partnershipDocumentVersion:PARTNERSHIP_DOCUMENT.version,partnershipDocumentHash:PARTNERSHIP_DOCUMENT.sha256,firstName:'Test',lastName:'Automatic',email,code,instagram:'fictional',signature:'Test Automatic',applicationVersion:STANDARD_VERSION,agree:true,adult:true,electronicConsent:true,extensionConsent:true}
await check('signup rejects old consent, missing consent and cross-site requests',async()=>{
 assert.equal((await req('/api/affiliate/apply',{body,headers:{origin:'https://evil.invalid'}})).status,403)
 assert.equal((await req('/api/affiliate/apply',{body:{...body,email:'oldconsent@example.invalid',applicationVersion:'motion-application-2026-11-19-v1'}})).status,400)
 assert.equal((await req('/api/affiliate/apply',{body:{...body,email:'missingconsent@example.invalid',agree:false}})).status,400)
})
await check('direct signup cannot bypass the PDF acknowledgment or accept a different document',async()=>{
 for(const [suffix,change] of [['absent',{partnershipAcknowledged:undefined}],['string',{partnershipAcknowledged:'true'}],['version',{partnershipDocumentVersion:'old'}],['hash',{partnershipDocumentHash:'wrong'}]]) {
  const email=`pdf-${suffix}@example.invalid`
  const response=await req('/api/affiliate/apply',{body:{...body,email,...change}})
  assert.equal(response.status,400)
  assert.equal((await response.json()).field,'partnershipAcknowledgment')
  assert.equal((await query('SELECT id FROM affiliates WHERE email=$1',[email])).length,0)
 }
 assert.equal((await outbox()).length,0)
 const pdf=await req(PARTNERSHIP_DOCUMENT.url)
 assert.equal(pdf.status,200);assert.match(pdf.headers.get('content-type'),/application\/pdf/)
 assert.equal(createHash('sha256').update(Buffer.from(await pdf.arrayBuffer())).digest('hex'),PARTNERSHIP_DOCUMENT.sha256)
})
await check('signup is approved at 15%, reserves the identifier and creates no active agreement before verification',async()=>{
 assert.equal((await req('/api/affiliate/apply',{body})).status,200)
 assert.equal((await req('/api/affiliate/apply',{body})).status,409)
 const [a]=await query('SELECT * FROM affiliates WHERE email=$1',[email]);assert.equal(a.status,'approved');assert.equal(Number(a.custom_rate),15);assert.equal(a.source_program,STANDARD_SOURCE);assert.equal(a.application_consent.partnershipAcknowledgment.document.sha256,PARTNERSHIP_DOCUMENT.sha256);assert.ok(a.application_consent.partnershipAcknowledgment.acknowledgedAt)
 assert.equal((await query('SELECT * FROM affiliate_agreements WHERE affiliate_id=$1',[a.id])).length,0)
 const messages=await outbox();assert.equal(messages.length,1);assert.match(messages[0].subject,/approved/);assert.ok(!messages.some(m=>m.to.includes('admin@example.invalid')))
})
const cookie=await login(email)
await check('verified signup opens all dashboard sections and records one genuine standard acceptance',async()=>{
 for(const p of ['/partners','/partners/links','/partners/sales','/partners/payouts','/partners/settings','/partners/resources','/partners/agreement']) assert.equal((await req(p,{cookie})).status,200,p)
 const [a]=await query('SELECT g.* FROM affiliate_agreements g JOIN affiliates a ON a.id=g.affiliate_id WHERE a.email=$1',[email]);assert.equal(a.state,'active');assert.equal(a.company_signature,null);assert.equal(a.partnership_end_at,null);assert.ok(a.athlete_signature.emailVerifiedAt)
 assert.equal((await query('SELECT * FROM affiliate_commission_periods WHERE agreement_id=$1',[a.id])).length,1)
 const download=await req('/api/affiliate/agreement',{cookie});assert.match(download.headers.get('cache-control'),/no-store/);const text=await download.text();assert.match(text,/Test Automatic/);assert.match(text,/published_offer/);assert.match(text,/SEPARATE PDF ACKNOWLEDGMENT/);assert.ok(text.includes(PARTNERSHIP_DOCUMENT.sha256))
})
// Simulate the already-tested explicit admin approval for a fictional old applicant.
const old='old-applicant',hash=createHash('sha256').update(STANDARD_TERMS).digest('hex')
await query("INSERT INTO affiliates(id,email,code,first_name,last_name,status,custom_rate,program_version,source_program,application_consent) VALUES($1,'old@example.invalid','OLDTEST','Test','Prior','approved',15,'athlete_15_v1',$2,$3::jsonb)",[old,STANDARD_SOURCE,JSON.stringify({version:'motion-application-2026-11-19-v1',signature:'Test Prior'})])
await query("INSERT INTO affiliate_agreements(id,affiliate_id,version,document,document_hash,details,state) VALUES('old-offer',$1,$2,$3,$4,$5::jsonb,'offered')",[old,STANDARD_VERSION,STANDARD_TERMS,hash,JSON.stringify({products:'ALL',acceptanceMode:'published_offer'})])
const oldCookie=await login('old@example.invalid')
await check('older approved applicant must personally accept new terms before dashboard activation',async()=>{
 const r=await req('/partners',{cookie:oldCookie});assert.equal(r.status,307);assert.match(r.headers.get('location'),/partners\/agreement/)
 const page=await req('/partners/agreement',{cookie:oldCookie});assert.equal(page.status,200);assert.match(await page.text(),/Sign and activate my account/)
 assert.equal((await query('SELECT athlete_signature FROM affiliate_agreements WHERE affiliate_id=$1',[old]))[0].athlete_signature,null)
 const signature={hash,signature:'Test Prior',agree:true,adult:true,electronicConsent:true,extensionConsent:true}
 assert.equal((await req('/api/affiliate/agreement',{body:signature})).status,401)
 assert.equal((await req('/api/affiliate/agreement',{cookie:oldCookie,body:{...signature,hash:'stale'}})).status,400)
 assert.equal((await req('/api/affiliate/agreement',{cookie:oldCookie,body:{...signature,signature:'Test Automatic'}})).status,400)
 assert.equal((await req('/api/affiliate/agreement',{cookie:oldCookie,body:signature})).status,200)
 assert.equal((await req('/api/affiliate/agreement',{cookie:oldCookie,body:signature})).status,429)
 assert.equal((await req('/partners',{cookie:oldCookie})).status,200);assert.ok(!(await (await req('/api/affiliate/agreement',{cookie:oldCookie})).text()).includes('SEPARATE PDF ACKNOWLEDGMENT'))
})
await check('agreement IDs and profile writes cannot affect another account',async()=>{
 const r=await req('/api/affiliate/agreement?id='+old,{cookie});const text=await r.text();assert.match(text,/Test Automatic/);assert.ok(!text.includes('Test Prior'))
 assert.equal((await req('/api/affiliate/profile',{cookie,body:{id:old,phone:'FICTIONAL',custom_rate:99,status:'pending'}})).status,200)
 const [other]=await query('SELECT phone,custom_rate FROM affiliates WHERE id=$1',[old]);assert.equal(other.phone,null);assert.equal(Number(other.custom_rate),15)
})
let proof
await check('full-price referral path generates a signed attribution cookie',async()=>{
 const r=await req('/r/'+code+'?to=/shop');assert.equal(r.status,307);assert.equal(new URL(r.headers.get('location'),f.base).pathname,'/shop');proof=decodeURIComponent(r.headers.getSetCookie().find(c=>c.startsWith('motion_ref_proof=')).split(';')[0].split('=').slice(1).join('='));assert.ok(proof)
})
await check('signed Shopify delivery credits standard affiliates once at 15%',async()=>{
 const order={id:'9876543210123',email:'customer@example.invalid',created_at:new Date().toISOString(),source_name:'web',customer:{orders_count:3},subtotal_price:'8',note_attributes:[{name:'motion_ref',value:code},{name:'motion_ref_proof',value:proof}],line_items:[{product_id:101,quantity:1,price:'10',discount_allocations:[{amount:'2'}],title:'Fictional pouch'}]}
 const raw=JSON.stringify(order),post=()=>fetch(f.base+'/api/affiliate/webhook',{method:'POST',headers:{'content-type':'application/json','x-shopify-hmac-sha256':createHmac('sha256',f.key).update(raw).digest('base64')},body:raw})
 assert.equal((await post()).status,200);assert.equal((await post()).status,200)
 const rows=await query('SELECT * FROM affiliate_commissions WHERE shopify_order_id=$1',[order.id]);assert.equal(rows.length,1);assert.equal(Number(rows[0].amount),1.2);assert.equal(Number(rows[0].rate),15)
})
await check('private admin and payout endpoints remain protected',async()=>{
 for(const p of ['/api/hq/export?type=payouts','/api/affiliate/admin/applications','/api/affiliate/cron']) assert.equal((await req(p)).status,401)
})
await writeFile(new URL('../docs/testing/standard-signup-http.json',import.meta.url),JSON.stringify({at:new Date().toISOString(),environment:'isolated localhost, fictional accounts, captured email, no payments',passed},null,2))
console.log(passed.length+' checks passed')
