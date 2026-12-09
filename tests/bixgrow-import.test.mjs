import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { PGlite } from '@electric-sql/pglite'
import ts from 'typescript'
function load(file, mocks) {
 const exports={}; const source=ts.transpileModule(readFileSync(new URL(`../${file}`,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 runInNewContext(source,{exports,URL,URLSearchParams,process:{env:{AFFILIATE_DATABASE_URL:'test-only'}},require:n=>{if(!(n in mocks))throw Error(n);return mocks[n]}});return exports
}
test('BixGrow import preserves accounts, exact unpaid balances and attribution atomically', async t=>{
 const pg=new PGlite(); await pg.waitReady;t.after(()=>pg.close());
 const sql=async(parts,...params)=>(await pg.query(parts.reduce((s,p,i)=>s+(i?`$${i}`:'')+p,''),params)).rows;
 const db=load('lib/affiliate-db.ts',{'@neondatabase/serverless':{neon:()=>sql}});
 const {importBixgrow}=load('lib/bixgrow-import.ts',{'./affiliate-db':db});
 const data={checksum:'a'.repeat(64),summary:{accounts:2},accounts:[
 {id:'bg_1',code:'ABC123ABCD',email:'one@example.invalid',first_name:'One',custom_rate:10,source_program:'Existing 10%',status:'approved',payout_method:'venmo',payout_email:'sample-handle',created_at:'2026-02-02T10:00:00-05:00'},
 {id:'bg_2',code:'XYZ123WXYZ',email:'two@example.invalid',custom_rate:30,source_program:'GOLD TIER',status:'denied',created_at:'2026-02-02T10:00:00-05:00'}],
 profiles:[{affiliate_id:'bg_1',profile:{'Standard link':'https://www.motionpouches.com?bg_ref=abc123abcd'}}],aliases:[{code:'OLDCODE',affiliate_id:'bg_1'}],
 commissions:[{shopify_order_id:'123',affiliate_id:'bg_1',customer_email:'customer@example.invalid',basis_amount:'22.50',rate:10,amount:'2.26',tier:'Existing 10%',status:'approved',created_at:'2026-05-01T14:00:00-04:00',is_renewal:false,source_order:'#123'},
 {shopify_order_id:'124',affiliate_id:'bg_1',customer_email:'other@example.invalid',basis_amount:'50',rate:10,amount:'5',tier:'Existing 10%',status:'reversed',created_at:'2026-05-01T14:00:00-04:00',is_renewal:false,source_order:'#124'}],
 locks:[{email:'customer@example.invalid',affiliate_id:'bg_1',first_order_id:'123',locked_at:'2026-05-01T14:00:00-04:00'}]};
 const [r]=await importBixgrow(data);assert.equal(r.accounts,2);assert.equal(r.commissions,2);assert.equal(r.customer_locks,1);
 assert.equal((await db.getAffiliateByCode('oldcode')).id,'bg_1');
 const [a]=await sql`SELECT * FROM affiliates WHERE id='bg_1'`;assert.equal(a.program_version,'bixgrow_v1');assert.equal(Number(a.custom_rate),10);assert.equal(a.payout_method,'venmo');assert.equal(a.agreed_terms_at,null);assert.equal(a.w9_on_file,false);
 assert.equal((await db.getAffiliateByEmail('two@example.invalid')).status,'denied');
 assert.equal(Number((await sql`SELECT SUM(amount) AS total FROM affiliate_commissions WHERE status='approved' AND reversed_at IS NULL`)[0].total),2.26);
 assert.equal((await sql`SELECT * FROM affiliate_email_log`).length,0);assert.equal((await sql`SELECT * FROM affiliate_payouts`).length,0);
 await sql`UPDATE affiliates SET phone='updated' WHERE id='bg_1'`;assert.equal((await importBixgrow(data))[0].accounts,0);assert.equal((await db.getAffiliateByEmail('one@example.invalid')).phone,'updated');
 await assert.rejects(importBixgrow({...data,checksum:'b'.repeat(64)}));
 assert.equal((await sql`SELECT * FROM affiliate_migration_batches`).length,1);
 await assert.rejects(importBixgrow({...data,checksum:'c'.repeat(64),aliases:[{code:'ABC123ABCD',affiliate_id:'bg_1'}]}),/Conflicting/);
});

test('imported programs keep their attribution and payment rules without automated outreach', async t=>{
 const pg=new PGlite();await pg.waitReady;t.after(()=>pg.close());
 const sql=async(parts,...params)=>(await pg.query(parts.reduce((s,p,i)=>s+(i?`$${i}`:'')+p,''),params)).rows;
 const db=load('lib/affiliate-db.ts',{'@neondatabase/serverless':{neon:()=>sql}});await db.ensureAffiliateSchema();
 const neverMail={sendOnce:()=>{throw Error('Unexpected email to migrated member')}};
 const ledger=load('lib/affiliate-commissions.ts',{'./contract-referral':{verifyReferralProof:(token)=>token==='valid'},'./contract-commissions':{creditContractOrder:()=>{throw Error('Wrong program')},reverseContractOrder:async()=>0},'./affiliate-db':db,'./affiliate-fraud':{raiseFlag:async()=>{}},'./affiliate-notify':neverMail,'./affiliate-email':{}});
 const jobs=load('lib/affiliate-jobs.ts',{'./contract-commissions':{buildContractPayouts:async()=>[]},'./affiliate-db':db,'./affiliate-commissions':ledger,'./affiliate-fraud':{scanFraud:async()=>({raised:0})},'./affiliate-notify':neverMail,'./affiliate-email':{}});
 await sql`INSERT INTO affiliates(id,code,email,tier,custom_rate,status,program_version,source_program,approved_at,payout_method,payout_email) VALUES ('legacy','LEGACYTEST','member@example.invalid','bixgrow',10,'approved','bixgrow_v1','MOTION Affialtes Tier 3','2024-01-01','venmo','sample-handle'),('gold','GOLDMEMBER','gold@example.invalid','bixgrow',30,'approved','bixgrow_v1','GOLD TIER','2024-01-01','cashapp','sample-handle')`;
 await sql`INSERT INTO affiliate_code_aliases VALUES ('EXISTING10','legacy','BixGrow')`;
 const line=(price,quantity=1,discount=0)=>({productId:'1',price,quantity,discount,giftCard:false,excluded:false});
 const order=(id,extra={})=>({shopifyOrderId:id,email:'buyer'+id+'@example.invalid',discountCodes:[],refCode:'LEGACYTEST',productSubtotal:100,contractLines:[line(100)],ordersCount:9,isSubscription:false,orderCreatedAt:'2026-11-20T12:00:00Z',refProof:'valid',...extra});
 assert.equal((await ledger.creditOrder(order('501'))).credited,true);
 assert.equal((await ledger.creditOrder(order('501'))).reason,'already_processed');
 assert.equal((await sql`SELECT status FROM affiliate_commissions WHERE shopify_order_id='501'`)[0].status,'approved');
 assert.equal((await ledger.creditOrder(order('502',{refProof:'expired'}))).reason,'expired_or_unverified_referral');
 assert.equal((await ledger.creditOrder(order('503',{googleAdsReferral:true}))).reason,'google_ads_referral_not_allowed');
 assert.equal((await ledger.creditOrder(order('504',{refCode:null,refProof:undefined,discountCodes:['EXISTING10']}))).credited,true);
 await sql`INSERT INTO affiliate_customer_locks VALUES ('returning@example.invalid','legacy','old','2024-01-01'),('goldreturn@example.invalid','gold','oldgold','2024-01-01')`;
 assert.equal((await ledger.creditOrder(order('505',{email:'returning@example.invalid',refCode:null,refProof:undefined,isSubscription:true}))).credited,true);
 assert.equal((await ledger.creditOrder(order('506',{email:'goldreturn@example.invalid',refCode:null,refProof:undefined}))).reason,'past_renewal_window');
 assert.equal((await ledger.creditOrder(order('507',{email:'member@example.invalid'}))).reason,'self_purchase');
 assert.equal((await jobs.recalcTiers()).changed.length,0);
 assert.equal((await jobs.sendInactivityNudges()).sent,0);
 assert.equal((await jobs.sendMonthlyStatements(new Date('2026-12-15'))).sent,0);
 assert.equal((await jobs.buildPayouts()).payouts.length,0);
 assert.equal((await jobs.buildBixgrowPayouts()).length,0);
 await sql`UPDATE affiliates SET w9_on_file=true WHERE id='legacy'`;
 const batches=await Promise.all([jobs.buildBixgrowPayouts(),jobs.buildBixgrowPayouts()]);assert.equal(batches.flat().length,1);
 const [payout]=await sql`SELECT * FROM affiliate_payouts`;assert.equal(payout.status,'pending');assert.equal(Number(payout.amount),30);
 assert.equal((await sql`SELECT * FROM affiliate_commissions WHERE status='paid'`).length,0);
 await ledger.reverseOrder({shopifyOrderId:'501',shopifyRefundId:'refund-a',refundedProductAmount:50});
 assert.equal(Number((await sql`SELECT amount FROM affiliate_payouts`)[0].amount),25);
 await ledger.reverseOrder({shopifyOrderId:'501',shopifyRefundId:'refund-a',refundedProductAmount:50});
 assert.equal(Number((await sql`SELECT amount FROM affiliate_payouts`)[0].amount),25);
 await sql`UPDATE affiliate_commissions SET status='paid' WHERE shopify_order_id='501'`;
 await ledger.reverseOrder({shopifyOrderId:'501',shopifyRefundId:'refund-b',refundedProductAmount:20});
 assert.equal(Number((await sql`SELECT amount FROM affiliate_commissions WHERE shopify_order_id='501' AND kind='refund:refund-b'`)[0].amount),-2);
 assert.equal(Number((await sql`SELECT amount FROM affiliate_commissions WHERE shopify_order_id='501' AND kind='sale'`)[0].amount),5);
 await ledger.reverseOrder({shopifyOrderId:'501',shopifyRefundId:'refund-b',refundedProductAmount:20});
 assert.equal((await sql`SELECT * FROM affiliate_commissions WHERE shopify_order_id='501' AND kind LIKE 'refund:%'`).length,1);
 // Real historical rounding cases, with entirely fictional accounts and order IDs.
 assert.equal(ledger.bixgrowCommissionAmount([line(12.5,1,1.25),line(12.5,1,1.25)],22.5,10),2.26);
 assert.equal(ledger.bixgrowCommissionAmount([line(7.45),line(7.45,3),line(7.45,3)],52.15,10),5.23);
 assert.throws(()=>ledger.bixgrowCommissionAmount([line(7.45)],52.15,10),/do not match/);
 assert.throws(()=>ledger.bixgrowCommissionAmount(undefined,52.15,10),/required/);
 await ledger.creditOrder(order('508',{productSubtotal:22.5,contractLines:[line(11.25),line(11.25)]}));
 await ledger.reverseOrder({shopifyOrderId:'508',shopifyRefundId:'rounding-full',refundedProductAmount:22.5});
 const [fullyRefunded]=await sql`SELECT amount,status FROM affiliate_commissions WHERE shopify_order_id='508'`;
 assert.equal(Number(fullyRefunded.amount),0);assert.equal(fullyRefunded.status,'reversed');
 await ledger.creditOrder(order('509',{productSubtotal:22.5,contractLines:[line(11.25),line(11.25)]}));
 await ledger.reverseOrder({shopifyOrderId:'509',shopifyRefundId:'rounding-partial-a',refundedProductAmount:10});
 await ledger.reverseOrder({shopifyOrderId:'509',shopifyRefundId:'rounding-partial-b',refundedProductAmount:12.5});
 assert.equal(Number((await sql`SELECT amount FROM affiliate_commissions WHERE shopify_order_id='509'`)[0].amount),0);
 await ledger.reverseOrder({shopifyOrderId:'510',shopifyRefundId:'before-order',refundedProductAmount:100});
 await ledger.creditOrder(order('510',{event:'created'}));
 assert.equal(Number((await sql`SELECT amount FROM affiliate_commissions WHERE shopify_order_id='510'`)[0].amount),0);
 await ledger.cancelAffiliateOrder('511');
 assert.equal((await ledger.creditOrder(order('511',{event:'created'}))).reason,'order_cancelled');
 await ledger.creditOrder(order('512',{event:'created'}));
 assert.equal((await ledger.creditOrder(order('512',{event:'paid'}))).reason,'already_processed');
 await ledger.cancelAffiliateOrder('512');
 assert.equal(Number((await sql`SELECT amount FROM affiliate_commissions WHERE shopify_order_id='512'`)[0].amount),0);
});

test('every exported shortlink and bg_ref URL redirects safely and retains tracking parameters',()=>{
 const map=JSON.parse(readFileSync(new URL('../lib/bixgrow-shortlinks.json',import.meta.url),'utf8'));
 const {bixgrowReferralRedirect:redirect}=load('lib/bixgrow-referral.ts',{'./bixgrow-shortlinks.json':{default:map}});
 for(const [path,code] of Object.entries(map))assert.equal(redirect(new URL('https://www.motionpouches.com'+path)),`/r/${code}?to=%2F`);
 const r=redirect(new URL('https://www.motionpouches.com/shop?bg_ref=abc123abcd&utm_source=test'));
 assert.equal(r,'/r/ABC123ABCD?to=%2Fshop%3Futm_source%3Dtest');
 assert.equal(redirect(new URL('https://www.motionpouches.com/r/ABC123ABCD?bg_ref=abc123abcd')),null);
 assert.equal(redirect(new URL('https://www.motionpouches.com/partners?bg_ref=abc123abcd')),null);
 assert.equal(redirect(new URL('https://www.motionpouches.com/?bg_ref=https://bad.example')),null);
});

test('only 10% and 15% can be assigned or earned prospectively; historical refunds use the original rate', async t=>{
 const pg=new PGlite();await pg.waitReady;t.after(()=>pg.close());
 const sql=async(parts,...params)=>(await pg.query(parts.reduce((s,p,i)=>s+(i?`$${i}`:'')+p,''),params)).rows;
 const db=load('lib/affiliate-db.ts',{'@neondatabase/serverless':{neon:()=>sql}});await db.ensureAffiliateSchema();
 const ledger=load('lib/affiliate-commissions.ts',{'./contract-referral':{verifyReferralProof:()=>true},'./contract-commissions':{reverseContractOrder:async()=>0},'./affiliate-db':db,'./affiliate-fraud':{},'./affiliate-notify':{sendOnce:()=>{throw Error('Unexpected mail')}},'./affiliate-email':{}});
 const hq=load('lib/hq-data.ts',{'./affiliate-db':db,'./affiliate-commissions':ledger,'./affiliate-jobs':{},'./shopify-admin':{}});
 await sql`INSERT INTO affiliates(id,code,email,tier,custom_rate,status,program_version,source_program) VALUES ('rate_policy','RATEPOLICY','rate@example.invalid','bixgrow',30,'approved','bixgrow_v1','GOLD TIER')`;
 assert.equal(ledger.resolveSaleRate({custom_rate:30},ledger.FALLBACK_SETTINGS),15);
 assert.equal(ledger.resolveSaleRate({custom_rate:10},ledger.FALLBACK_SETTINGS),10);
 assert.equal(ledger.resolveSaleRate({tier:'limitless'},{...ledger.FALLBACK_SETTINGS,tiers:[{key:'limitless',rate:25}]}),15);
 await ledger.creditOrder({shopifyOrderId:'rate-new',email:'buyer-rate@example.invalid',discountCodes:[],refCode:'RATEPOLICY',productSubtotal:100,contractLines:[{productId:'1',price:100,quantity:1,discount:0}],ordersCount:1,isSubscription:false,orderCreatedAt:new Date().toISOString(),refProof:'valid'});
 assert.equal(Number((await sql`SELECT rate FROM affiliate_commissions WHERE shopify_order_id='rate-new'`)[0].rate),15);
 for(const rate of ['0','12','20','25','30','60','NaN'])await assert.rejects(hq.updatePartner('rate_policy',{customRate:rate},['bixgrow']),/10% or 15%/);
 for(const rate of ['10','15']){await hq.updatePartner('rate_policy',{customRate:rate},['bixgrow']);assert.equal(Number((await db.getAffiliateById('rate_policy')).custom_rate),Number(rate));}
 const settings=await hq.loadHqSettings();const input={tiers:settings.tiers,l1:0,l2:0,cookieDays:30,pendingDays:30,renewalMonths:12,payoutMin:25,payoutDay:15,customerPct:15,perCan:6,monthlyCap:12};
 for(const rate of [12,20,30])await assert.rejects(hq.saveHqSettings({...input,tiers:settings.tiers.map((x,i)=>i===0?{...x,rate}:x)}));
 await assert.rejects(hq.saveHqSettings({...input,l1:5}),/Recruiting bonuses/);await hq.saveHqSettings(input);
 await sql`INSERT INTO affiliate_commissions(shopify_order_id,affiliate_id,kind,basis_amount,rate,amount,status,tier) VALUES ('rate-old','rate_policy','sale',100,30,30,'paid','bixgrow')`;
 await ledger.reverseOrder({shopifyOrderId:'rate-old',shopifyRefundId:'old-rate-refund',refundedProductAmount:30});
 const rows=await sql`SELECT amount,status FROM affiliate_commissions WHERE shopify_order_id='rate-old' ORDER BY amount DESC`;
 assert.equal(Number(rows[0].amount),30);assert.equal(rows[0].status,'paid');assert.equal(Number(rows[1].amount),-9);
});
