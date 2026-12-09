import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
import {createHmac} from 'node:crypto'
const f=JSON.parse(await readFile('/tmp/motion-affiliate-fixture.json','utf8'))
assert.equal(f.base,'http://127.0.0.1:3211','This test requires the separate migration fixture')
const passed=[]
const check=async(name,fn)=>{await fn();passed.push(name);console.log('PASS',name)}
const query=async(query,params=[])=>{const r=await fetch(f.bridge+'/sql',{method:'POST',headers:{'x-fixture-key':f.key,'content-type':'application/json'},body:JSON.stringify({query,params})});assert.equal(r.status,200);return r.json()}
const req=(path,{body,cookie='',headers={}}={})=>fetch(f.base+path,{method:body===undefined?'GET':'POST',redirect:'manual',headers:{origin:f.base,'sec-fetch-site':'same-origin','content-type':'application/json',...(cookie?{cookie}:{}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})})
const outbox=async()=> (await fetch(f.bridge+'/outbox',{headers:{'x-fixture-key':f.key}})).json()
const login=async(email,admin=false)=>{
 const route=admin?'/api/hq/login':'/api/affiliate/login';assert.equal((await req(route+'/request',{body:{email}})).status,200)
 const code=(await outbox()).filter(x=>x.to.includes(email)&&x.subject.includes('login code')).at(-1).subject.match(/^\d{6}/)[0]
 const r=await req(route+'/verify',{body:{email,code}});assert.equal(r.status,200);return r.headers.get('set-cookie').split(';')[0]
}
await req('/api/affiliate/login/request',{body:{email:'nonexistent@example.invalid'}})
await query('TRUNCATE affiliates CASCADE');
await query('TRUNCATE affiliate_login_codes');
await query(`INSERT INTO affiliates (id,code,email,first_name,last_name,tier,custom_rate,status,program_version,source_program,payout_method,payout_email,created_at)
 SELECT 'fixture_bg_'||i, CASE WHEN i=0 THEN 'LEGACY0001' ELSE 'X'||lpad(i::text,9,'0') END, 'legacy'||i||'@example.invalid','Fictional','Partner '||i,'bixgrow',10,CASE WHEN i>=1006 THEN 'denied' ELSE 'approved' END,'bixgrow_v1','MOTION Affialtes Tier 3','venmo','Example-Handle','2026-02-01' FROM generate_series(0,1007) i`)
await query("INSERT INTO affiliate_code_aliases VALUES ('EXISTING10','fixture_bg_0','BixGrow')")
await query("INSERT INTO affiliate_commissions(shopify_order_id,affiliate_id,kind,basis_amount,rate,amount,status,reversed_at,created_at) VALUES ('10001','fixture_bg_0','sale',22.50,10,2.26,'approved',NULL,'2026-05-01'),('10002','fixture_bg_0','sale',50,10,5,'reversed','2026-05-02','2026-05-02')")
await check('denied accounts remain denied and receive no login code',async()=>{
 const before=(await outbox()).length;assert.equal((await req('/api/affiliate/login/request',{body:{email:'legacy1007@example.invalid'}})).status,200);assert.equal((await outbox()).length,before)
})
const cookie=await login('legacy0@example.invalid')
await check('migrated member login reaches all supported dashboard pages with exact existing terms',async()=>{
 for(const p of ['/partners','/partners/links','/partners/sales','/partners/payouts','/partners/settings','/partners/resources']){const r=await req(p,{cookie});assert.equal(r.status,200,p);const html=await r.text();assert.ok(!html.includes('earn 15% of eligible'),p);assert.ok(!html.includes('Creators who apply through this link join your team'),p)}
 const home=await(await req('/partners',{cookie})).text();assert.ok(home.includes('$2.26'));assert.match(home,/10(?:<!--.*?-->)*%/);
 const links=await(await req('/partners/links',{cookie})).text();assert.ok(links.includes('EXISTING10'))
 for(const p of ['/partners/shop','/partners/team','/partners/blueprint'])assert.equal((await req(p,{cookie})).status,307)
})
await check('payment handles persist and members cannot change protected account fields',async()=>{
 assert.equal((await req('/api/affiliate/profile',{cookie,body:{payoutMethod:'cashapp',payoutEmail:'$CaseSensitiveTest',customRate:99,status:'approved'}})).status,200)
 const [a]=await query("SELECT custom_rate,payout_method,payout_email FROM affiliates WHERE id='fixture_bg_0'");assert.equal(Number(a.custom_rate),10);assert.equal(a.payout_method,'cashapp');assert.equal(a.payout_email,'$CaseSensitiveTest')
})
let proof
await check('old bg_ref links redirect safely and produce a signed 30-day attribution cookie',async()=>{
 const r=await req('/shop?bg_ref=legacy0001&utm_source=test');assert.equal(r.status,307);assert.ok(r.headers.get('location').includes('/r/LEGACY0001'))
 const next=await req(new URL(r.headers.get('location'),f.base).pathname+new URL(r.headers.get('location'),f.base).search);assert.equal(next.headers.get('location'),'/shop?utm_source=test')
 proof=decodeURIComponent(next.headers.getSetCookie().find(x=>x.startsWith('motion_ref_proof=')).split(';')[0].split('=').slice(1).join('='));assert.ok(proof)
})
await check('real webhook route credits existing rate once for a returning customer',async()=>{
 const body={id:90001,email:'buyer@example.invalid',created_at:new Date().toISOString(),customer:{orders_count:9},subtotal_price:'100',note_attributes:[{name:'motion_ref',value:'LEGACY0001'},{name:'motion_ref_proof',value:proof}],line_items:[{product_id:101,quantity:1,price:'100'}]};const raw=JSON.stringify(body)
 for(let i=0;i<2;i++){const r=await fetch(f.base+'/api/affiliate/webhook',{method:'POST',headers:{'content-type':'application/json','x-shopify-hmac-sha256':createHmac('sha256',f.key).update(raw).digest('base64')},body:raw});assert.equal(r.status,200);const j=await r.json();assert.equal(j.credited,i===0)}
 const rows=await query("SELECT amount,status FROM affiliate_commissions WHERE shopify_order_id='90001'");assert.equal(rows.length,1);assert.equal(Number(rows[0].amount),10);assert.equal(rows[0].status,'approved')
})
await check('daily cron neither changes imported rates nor sends automated outreach or marks money paid',async()=>{
 const before=(await outbox()).length;assert.equal((await req('/api/affiliate/cron',{headers:{authorization:'Bearer '+f.key}})).status,200);assert.equal((await outbox()).length,before)
 assert.equal((await query("SELECT * FROM affiliates WHERE custom_rate<>10")).length,0);assert.equal((await query('SELECT * FROM affiliate_payouts')).length,0)
})
await check('webhook preserves per-line cents and a full refund clears the entire balance',async()=>{
 const signedPost=async(path,body)=>{const raw=JSON.stringify(body);const r=await fetch(f.base+path,{method:'POST',headers:{'content-type':'application/json','x-shopify-hmac-sha256':createHmac('sha256',f.key).update(raw).digest('base64')},body:raw});assert.equal(r.status,200);return r.json()}
 await signedPost('/api/affiliate/webhook',{id:90002,email:'rounding@example.invalid',created_at:new Date().toISOString(),subtotal_price:'22.50',discount_codes:[{code:'EXISTING10'}],line_items:[{product_id:101,quantity:1,price:'12.50',discount_allocations:[{amount:'1.25'}]},{product_id:102,quantity:1,price:'12.50',discount_allocations:[{amount:'1.25'}]}]});
 assert.equal(Number((await query("SELECT amount FROM affiliate_commissions WHERE shopify_order_id='90002'"))[0].amount),2.26)
 await signedPost('/api/affiliate/refund',{id:80002,order_id:90002,refund_line_items:[{subtotal:'11.25',line_item:{product_id:101}},{subtotal:'11.25',line_item:{product_id:102}}]});
 const [row]=await query("SELECT amount,status FROM affiliate_commissions WHERE shopify_order_id='90002'");assert.equal(Number(row.amount),0);assert.equal(row.status,'reversed')
})
await check('created orders, paid retries, cancellations and paid refunds preserve migrated balances',async()=>{
 const send=async(topic,body)=>{const raw=JSON.stringify(body);const r=await fetch(f.base+(topic==='refunds/create'?'/api/affiliate/refund':'/api/affiliate/webhook'),{method:'POST',headers:{'content-type':'application/json','x-shopify-topic':topic,'x-shopify-hmac-sha256':createHmac('sha256',f.key).update(raw).digest('base64')},body:raw});assert.equal(r.status,200);return r.json()}
 const order=id=>({id,email:'event'+id+'@example.invalid',created_at:new Date().toISOString(),subtotal_price:'100',discount_codes:[{code:'EXISTING10'}],line_items:[{product_id:101,quantity:1,price:'100'}]})
 assert.equal((await send('orders/create',order(90003))).credited,true)
 assert.equal((await send('orders/paid',order(90003))).credited,false)
 await send('orders/cancelled',order(90003));await send('orders/paid',order(90003))
 assert.equal(Number((await query("SELECT amount FROM affiliate_commissions WHERE shopify_order_id='90003'"))[0].amount),0)
 await send('orders/create',order(90004));await query("UPDATE affiliate_commissions SET status='paid' WHERE shopify_order_id='90004'")
 const refund={id:80004,order_id:90004,refund_line_items:[{subtotal:'40',line_item:{product_id:101}}]}
 await send('refunds/create',refund);await send('refunds/create',refund)
 const rows=await query("SELECT amount,status,kind FROM affiliate_commissions WHERE shopify_order_id='90004' ORDER BY amount DESC")
 assert.equal(rows.length,2);assert.equal(Number(rows[0].amount),10);assert.equal(rows[0].status,'paid');assert.equal(Number(rows[1].amount),-4);assert.equal(rows[1].status,'approved')
 await send('orders/cancelled',order(90005));assert.equal((await send('orders/create',order(90005))).credited,false)
 assert.equal((await query("SELECT * FROM affiliate_commissions WHERE shopify_order_id='90005'")).length,0)
})
const admin=await login('admin@example.invalid',true)
await check('owner can paginate all 1008 members and export every account',async()=>{
 const first=await req('/partners-hq/partners',{cookie:admin});assert.equal(first.status,200);const html=await first.text();assert.ok(html.includes('1008'));assert.ok(html.includes('Next page'));
 assert.equal((await req('/partners-hq/partners?page=21',{cookie:admin})).status,200)
 const exportRes=await req('/api/hq/export?type=partners',{cookie:admin});assert.equal(exportRes.status,200);assert.equal((await exportRes.text()).trim().split(/\r?\n/).length,1009)
 assert.equal((await req('/api/hq/export?type=partners',{cookie})).status,401)
})
await writeFile(new URL('../docs/testing/bixgrow-http-acceptance.json',import.meta.url),JSON.stringify({at:new Date().toISOString(),environment:'isolated local fixture, fictional records only',passed},null,2))
console.log(passed.length+' migrated-program HTTP checks passed')
