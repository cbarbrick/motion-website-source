import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
const f=JSON.parse(await readFile('/tmp/motion-affiliate-fixture.json','utf8'))
const passed=[]
const sql=async(query,params=[])=>{const r=await fetch(f.bridge+'/sql',{method:'POST',headers:{'x-fixture-key':f.key,'content-type':'application/json'},body:JSON.stringify({query,params})});assert.equal(r.status,200);return r.json()}
const req=(p,options={})=>fetch(f.base+p,{redirect:'manual',...options})
const check=async(name,fn)=>{await fn();passed.push(name);console.log('PASS',name)}
await check('all listed brand downloads and original agreement PDF resolve',async()=>{
 for(const p of ['/motion-logo-official.png','/bluerasp-pouch-v3.png','/mint-pouch-v3.png','/mango-pouch-v3.png','/motion-creator-playbook.pdf','/agreements/motion-athlete-agreement-2026-11-19.pdf']) {const r=await req(p);assert.equal(r.status,200,p);assert.ok((await r.arrayBuffer()).byteLength>1000,p)}
})
const athlete=(await sql("SELECT id FROM affiliates WHERE email='athlete@example.invalid'"))[0]
await sql("INSERT INTO affiliate_admins (email,role,scope_affiliate_id,name) VALUES ('manager@example.invalid','manager',$1,'Fictional Manager') ON CONFLICT DO NOTHING",[athlete.id])
const login=async(email,base)=>{
 const post=body=>({method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)})
 assert.equal((await req(base+'/request',post({email}))).status,200)
 const out=await (await fetch(f.bridge+'/outbox',{headers:{'x-fixture-key':f.key}})).json()
 const code=out.filter(m=>m.to.includes(email)&&m.subject.includes('login code')).at(-1).subject.slice(0,6)
 const r=await req(base+'/verify',post({email,code}));assert.equal(r.status,200);return r.headers.get('set-cookie').split(';')[0]
}
const manager=await login('manager@example.invalid','/api/hq/login')
await check('network manager cannot reach contract signatures, payouts or access administration',async()=>{
 for(const p of ['/partners-hq/contracts/'+athlete.id,'/partners-hq/payouts','/partners-hq/access']) {const r=await req(p,{headers:{cookie:manager}});const html=await r.text();assert.ok(r.status===307 || (r.status===200 && html.includes('NEXT_REDIRECT')),p);assert.ok(!html.includes('Test Administrator'), 'Contract text must not leak')}
})
await check('network manager cannot export payment records',async()=>{
 assert.ok([401,403].includes((await req('/api/hq/export?type=payouts',{headers:{cookie:manager}})).status))
})
await check('malformed referral codes and redirect controls fail safely',async()=>{
 for(const p of ['/r/%25','/r/TESTATHLETE?to=%2F%09%2Fevil.invalid','/r/TESTATHLETE?to=%2F%5Cevil.invalid']) {const r=await req(p);assert.equal(r.status,307);assert.equal(new URL(r.headers.get('location'),f.base).origin,f.base)}
})
const cookie=await login('athlete@example.invalid','/api/affiliate/login')
await check('signed download is private and contains both exact signatures; legacy discounts are unavailable',async()=>{
 const r=await req('/api/affiliate/agreement',{headers:{cookie}});assert.equal(r.status,200);assert.match(r.headers.get('cache-control'),/no-store/)
 const copy=await r.text();assert.match(copy,/Test Administrator/);assert.match(copy,/Test Athlete/);assert.match(copy,/SIGNATURE RECORD/)
 const stash=await req('/api/affiliate/stash',{method:'POST',headers:{cookie,origin:f.base,'content-type':'application/json'},body:'{}'});assert.equal(stash.status,403)
})
await writeFile(new URL('../docs/testing/access-smoke.json',import.meta.url),JSON.stringify({at:new Date().toISOString(),passed},null,2))
console.log(`${passed.length} additional acceptance checks passed.`)
