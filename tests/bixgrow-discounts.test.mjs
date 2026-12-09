import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import * as crypto from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'
import ts from 'typescript'
function load(file, mocks, extra={}) {
 const exports={};const source=ts.transpileModule(readFileSync(new URL(`../${file}`,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 runInNewContext(source,{exports,process:{env:{AFFILIATE_DATABASE_URL:'test',AFFILIATE_SESSION_SECRET:'fictional-secret'}},require:n=>{if(!(n in mocks))throw Error(n);return mocks[n]},...extra});return exports
}
test('legacy discounts retain exact rules, reject ineligible referrals and recover concurrent Shopify creates',async t=>{
 const pg=new PGlite();await pg.waitReady;t.after(()=>pg.close());const sql=async(parts,...params)=>(await pg.query(parts.reduce((s,p,i)=>s+(i?`$${i}`:'')+p,''),params)).rows;
 const db=load('lib/affiliate-db.ts',{'@neondatabase/serverless':{neon:()=>sql}});await db.ensureAffiliateSchema();
 await sql`INSERT INTO affiliates(id,code,email,status,program_version,source_program) VALUES ('a','LEGACY0001','a@example.invalid','approved','bixgrow_v1','MOTION Affialtes Tier 3'),('b','LEGACY0002','b@example.invalid','denied','bixgrow_v1','MOTION Affialtes Tier 3'),('c','LEGACY0003','c@example.invalid','approved','athlete_15_v1',''),('g','GOLD000001','g@example.invalid','approved','bixgrow_v1','GOLD TIER')`;
 const creates=[],existing=new Map();let limits=0;
 const api={adminGraphQL:async(query,vars)=>{if(query.includes('query '))return {codeDiscountNodeByCode:existing.get(vars.code)||null};creates.push(vars.input);const code=vars.input.code;if(existing.has(code))return {discountCodeBasicCreate:{codeDiscountNode:null,userErrors:[{message:'Already exists'}]}};const node={id:'gid://shopify/DiscountCodeNode/1'};existing.set(code,node);return {discountCodeBasicCreate:{codeDiscountNode:node,userErrors:[]}}}};
 const discounts=load('lib/bixgrow-discounts.ts',{'server-only':{},'node:crypto':crypto,'./shopify-admin':api,'./affiliate-db':db,'./contract-referral':{verifyReferralProof:token=>!token.startsWith('expired')}});
 const input={code:'LEGACY0001',proof:`LEGACY0001.${Date.now()}.valid`,cartId:'gid://shopify/Cart/fictional?key=private-test-only'};
 const callback=async()=>{limits++};
 const [one,two]=await Promise.all([discounts.getBixgrowCoupon(input,callback),discounts.getBixgrowCoupon(input,callback)]);
 assert.equal(one,two);assert.match(one,/^MOTION5-[A-F0-9]{24}$/);assert.equal((await sql`SELECT * FROM affiliate_code_aliases`).length,1);
 const before=creates.length;assert.equal(await discounts.getBixgrowCoupon(input,callback),one);assert.equal(creates.length,before);
 const rules=creates[0];assert.equal(rules.customerGets.value.percentage,.05);assert.equal(rules.usageLimit,1);assert.equal(rules.customerGets.appliesOnSubscription,false);assert.equal(rules.customerGets.appliesOnOneTimePurchase,true);assert.equal(rules.combinesWith.productDiscounts,false);assert.equal(rules.combinesWith.orderDiscounts,false);assert.equal(rules.combinesWith.shippingDiscounts,false);assert.equal(rules.context.all,'ALL');assert.equal(rules.minimumRequirement,undefined);assert.ok(limits>0);
 assert.equal(await discounts.getBixgrowCoupon({...input,proof:'expired'},callback),null);
 assert.equal(await discounts.getBixgrowCoupon({...input,code:'LEGACY0002'},callback),null);
 assert.equal(await discounts.getBixgrowCoupon({...input,code:'LEGACY0003'},callback),null);
 assert.equal(await discounts.getBixgrowCoupon({...input,code:'GOLD000001'},callback),'DANO');
 assert.equal(creates.length,before);
});
test('customer coupon fetch is scoped to migrated referrals and one-time carts; failures retry without caching errors',async()=>{
 const document={cookie:''};let calls=0,fail=false;
 const {affiliateCustomerDiscount:get}=load('lib/affiliate-customer-discount.ts',{'./referral-code':{getRefCode:()=> 'LEGACY0001',getReferralProof:()=> 'LEGACY0001.valid'}},{document,fetch:async()=>{calls++;return {ok:!fail,json:async()=>({code:'TEST'})}}});
 const cart={id:'fictional',lines:{nodes:[{sellingPlanAllocation:null}]}};
 assert.equal(await get(cart),null);document.cookie='motion_ref_program=bixgrow_v1';
 assert.equal(await get({...cart,lines:{nodes:[{sellingPlanAllocation:{}}]}}),null);assert.equal(calls,0);
 fail=true;await assert.rejects(get(cart));fail=false;
 assert.equal(await get(cart),'TEST');assert.equal(await get(cart),'TEST');assert.equal(calls,2);
});
