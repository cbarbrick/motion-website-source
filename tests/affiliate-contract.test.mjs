import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import * as crypto from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'
import ts from 'typescript'

function load(file, mocks = {}) {
  const exports = {}
  const source = ts.transpileModule(readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  runInNewContext(source, { exports, Buffer, crypto, process: { env: { DATABASE_URL: 'isolated-test', AFFILIATE_SESSION_SECRET: 'test-only-referral-signing-key' } }, require: name => {
    if (name === 'node:crypto') return crypto
    if (!(name in mocks)) throw new Error(`Unexpected import ${name}`)
    return mocks[name]
  } })
  return exports
}
const terms = load('lib/athlete-terms.ts')
const standardTerms = load('lib/standard-affiliate-terms.ts')
const partnership = load('lib/partnership-acknowledgment.ts')
const pdfConsent = { partnershipAcknowledged: true, partnershipDocumentVersion: partnership.PARTNERSHIP_DOCUMENT.version, partnershipDocumentHash: partnership.PARTNERSHIP_DOCUMENT.sha256 }
const source = load('lib/athlete-agreement-source.ts')
const contract = load('lib/athlete-contract.ts', { './athlete-terms': terms, './athlete-agreement-source': source })
const referral = load('lib/contract-referral.ts')
const consent = { signature: 'Test Athlete', applicationVersion: terms.APPLICATION_VERSION, agree: true, adult: true, electronicConsent: true, extensionConsent: true }
const details = { companyAddress: '123 Test Street, Nashville TN', representative: 'Test Signer', title: 'Owner', noticeEmail: 'company@example.invalid', athleteAddress: '456 Test Street, Nashville TN', county: 'Davidson', products: '101', allocation: 'None', merchandise: 'None', benefitValue: '0', restrictions: 'None', videos: '0', length: 'None', deadline: '30', delivery: 'company@example.invalid', campaign: 'MOTION pouches', brief: 'Share your honest experience with no unapproved claims.', additional: 'None', variations: 'None' }

test('consent requires all explicit confirmations, current version and matching name', () => {
  const saved = contract.applicationConsent(consent, 'Test Athlete')
  assert.equal(saved.signature, 'Test Athlete'); assert.equal(saved.hash.length, 64)
  for (const key of ['agree','adult','electronicConsent','extensionConsent']) assert.throws(() => contract.applicationConsent({ ...consent, [key]: false }, 'Test Athlete'))
  assert.throws(() => contract.applicationConsent({ ...consent, applicationVersion: 'old' }, 'Test Athlete'))
  assert.throws(() => contract.applicationConsent({ ...consent, signature: 'Another Person' }, 'Test Athlete'))
  assert.throws(() => contract.validateDetails({ ...details, representative: 'None' }))
  assert.throws(() => contract.validateDetails({ ...details, county: '[County]' }))
  const document = contract.renderContract({ first_name: 'Test', last_name: 'Athlete', code: 'ATHLETE', email: 'athlete@example.invalid' }, details)
  assert.ok(document.includes('15% of Net Sales')); assert.ok(document.includes('including indefinitely'))
  assert.ok(document.includes('Schedule A')); assert.ok(!/\[[^\]]*\]/.test(document))
})

test('the acknowledged PDF is the exact preserved source document', () => {
  const bytes=readFileSync(new URL(`../public${partnership.PARTNERSHIP_DOCUMENT.url}`, import.meta.url))
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),partnership.PARTNERSHIP_DOCUMENT.sha256)
  assert.equal(partnership.getPartnershipAcknowledgment({version:standardTerms.STANDARD_VERSION}),null,'No acceptance is invented for existing accounts')
})

test('signed referral proofs expire and reject tampering', () => {
  const now = Date.now(), proof = referral.createReferralProof('ATHLETE', now)
  assert.ok(referral.verifyReferralProof(proof,'ATHLETE',new Date(now + 1000).toISOString()))
  assert.equal(referral.verifyReferralProof(proof,'OTHER',new Date(now + 1000).toISOString()), false)
  assert.equal(referral.verifyReferralProof(proof + 'x','ATHLETE',new Date(now + 1000).toISOString()), false)
  assert.equal(referral.verifyReferralProof(proof,'ATHLETE',new Date(now + 31 * 86400000).toISOString()), false)
  assert.equal(referral.verifyReferralProof(proof,'ATHLETE',new Date(now - 1000).toISOString()), false)
  assert.equal(contract.inCommissionWindow('2026-01-15', [{ starts_at:'2026-01-01',ends_at:'2026-01-10' },{starts_at:'2026-01-20',ends_at:'2026-01-30'}]), false)
})

test('complete contract workflow and ledger run in isolated Postgres', { timeout: 60000 }, async t => {
  const database = new PGlite(); await database.waitReady; t.after(() => database.close())
  const sql = async (parts, ...params) => (await database.query(parts.reduce((q, part, i) => q + (i ? `$${i}` : '') + part, ''), params)).rows
  const db = load('lib/affiliate-db.ts', { '@neondatabase/serverless': { neon: () => sql } })
  const standard = load('lib/standard-affiliate.ts', {'./affiliate-db':db,'./athlete-contract':contract,'./standard-affiliate-terms':standardTerms})
  const auth = load('lib/affiliate-auth.ts', {'./affiliate-db':db,'./standard-affiliate':standard})
  const emailCalls = []
  const applications = load('lib/affiliate-applications.ts', {
    './athlete-terms': terms, './standard-affiliate':standard, './standard-affiliate-terms':standardTerms, './affiliate-db': db, './partnership-acknowledgment': partnership,
    './affiliate-commissions': { FALLBACK_SETTINGS: {}, resolveSaleRate: () => 15 },
    './shopify-admin': { createAffiliateDiscountCode: () => { throw new Error('No Shopify writes allowed in tests') }, shopifyAdminReady: () => false },
    './affiliate-notify': { sendOnce: async () => false },
    './affiliate-email': { sendAffiliateEmail: async m => emailCalls.push(m), standardSignupEmail: () => 'signup approved' },
  })
  const flow = load('lib/athlete-contract-db.ts', { './affiliate-db': db, './athlete-contract': contract })
  const ledger = load('lib/contract-commissions.ts', { './affiliate-db': db, './athlete-contract-db': flow, './athlete-contract': contract, './contract-referral': referral, './standard-affiliate':standard })
  const fraud = load('lib/affiliate-fraud.ts', {'./affiliate-db':db})
  const hq = load('lib/hq-data.ts', {
    './affiliate-db':db, './affiliate-commissions':{round2:n=>Math.round(n*100)/100},
    './affiliate-jobs':{payoutHoldReason:a=>!a.w9_on_file ? 'Tax form missing' : !a.payout_email ? 'Payout details missing' : null}, './shopify-admin':{},
  })
  await db.ensureAffiliateSchema()
  await t.test('standard signup is approved automatically; email verification activates signed terms', async () => {
    const input = { ...consent, ...pdfConsent, applicationVersion:standardTerms.STANDARD_VERSION, firstName:'Test',lastName:'Athlete', email:'new@example.invalid',code:'NEWATHLETE',instagram:'@test' }
    assert.equal((await applications.submitApplication({...input,extensionConsent:false})).ok,false)
    assert.equal((await applications.submitApplication({...input,applicationVersion:terms.APPLICATION_VERSION})).ok,false)
    for (const change of [
      {partnershipAcknowledged:undefined}, {partnershipAcknowledged:false}, {partnershipAcknowledged:'true'},
      {partnershipDocumentVersion:'old'}, {partnershipDocumentHash:'changed'},
    ]) {
      const denied = await applications.submitApplication({...input,...change})
      assert.equal(denied.ok,false); assert.equal(denied.field,'partnershipAcknowledgment')
    }
    assert.equal(await db.getAffiliateByEmail(input.email),null,'Unacknowledged PDF cannot create an account')
    assert.equal(emailCalls.length,0)
    const result = await applications.submitApplication(input)
    assert.equal(result.ok,true)
    const applicant = await db.getAffiliateById(result.id)
    assert.equal(applicant.status,'approved'); assert.equal(applicant.source_program,standardTerms.STANDARD_SOURCE)
    assert.equal(applicant.application_consent.signature,'Test Athlete')
    const acknowledged=partnership.getPartnershipAcknowledgment(applicant.application_consent)
    assert.equal(acknowledged.document.sha256,partnership.PARTNERSHIP_DOCUMENT.sha256)
    assert.equal(acknowledged.text,partnership.PARTNERSHIP_ACKNOWLEDGMENT_TEXT)
    assert.ok(Date.parse(acknowledged.acknowledgedAt))
    assert.equal(applicant.application_consent.terms,standardTerms.STANDARD_TERMS,'The standard contract is unchanged')
    assert.equal(Number(applicant.custom_rate),15)
    assert.equal(emailCalls.length,1,'No human review email is sent')
    assert.equal(await flow.getAgreement(result.id),null,'Unverified signup cannot earn')
    await assert.rejects(applications.approveAffiliate(result.id,{createCode:false}),/contract review/)
    assert.equal((await applications.submitApplication(input)).ok,false)
    const login = await auth.issueLoginCode(input.email)
    assert.equal(login.status,'sent')
    assert.equal(await auth.verifyLoginCode(input.email,'invalid'),null)
    assert.equal(await flow.getAgreement(result.id),null)
    const token = await auth.verifyLoginCode(input.email,login.code)
    assert.equal((await auth.getAffiliateBySessionToken(token)).status,'approved')
    const a=await flow.getAgreement(result.id)
    assert.equal(a.state,'active');assert.equal(a.company_signature,null)
    assert.equal(a.partnership_end_at,null);assert.equal(standard.validStandardAcceptance(a),true)
    await standard.activateStandardAfterLogin(result.id)
    assert.equal((await sql`SELECT * FROM affiliate_commission_periods WHERE agreement_id=${a.id}`).length,1)
    // This fixture has no sales and is kept separate from the bespoke ledger below.
  })
  await sql`INSERT INTO affiliates (id,code,email,first_name,last_name,program_version,application_consent,w9_on_file,payout_method,payout_email) VALUES ('aff_test','ATHLETE','athlete@example.invalid','Test','Athlete',${terms.CONTRACT_PROGRAM},${JSON.stringify(contract.applicationConsent(consent, 'Test Athlete'))}::jsonb,true,'paypal','athlete@example.invalid')`
  const id = 'aff_test', actor = 'company@example.invalid'
  let agreement
  await t.test('approval requires reviewed document and both signatures; issued terms cannot be rewritten', async () => {
    await assert.rejects(flow.activateAgreement(id,true,actor))
    await flow.prepareAgreement(id,details,actor); agreement = await flow.getAgreement(id)
    await assert.rejects(flow.issueAgreement(id,agreement.document_hash,'Wrong Signer',true,actor))
    await assert.rejects(flow.issueAgreement(id,'stale','Test Signer',true,actor))
    await flow.issueAgreement(id,agreement.document_hash,'Test Signer',true,actor)
    await assert.rejects(flow.prepareAgreement(id,details,actor))
    await assert.rejects(flow.activateAgreement(id,true,actor))
    await assert.rejects(flow.signAgreement(id,{ ...consent,hash:'stale' },{ userAgent:'test' }))
    await assert.rejects(flow.signAgreement(id,{ ...consent,hash:agreement.document_hash,extensionConsent:false },{ userAgent:'test' }))
    await flow.signAgreement(id,{ ...consent,hash:agreement.document_hash },{ userAgent:'test' })
    await assert.rejects(flow.signAgreement(id,{ ...consent,hash:agreement.document_hash },{ userAgent:'test' }))
    await assert.rejects(flow.activateAgreement(id,false,actor))
    await flow.activateAgreement(id,true,actor)
    assert.equal((await db.getAffiliateById(id)).status,'approved')
    assert.equal(Number((await db.getAffiliateById(id)).custom_rate),15)
    assert.equal((await sql`SELECT * FROM affiliate_commission_periods WHERE agreement_id=(SELECT id FROM affiliate_agreements WHERE affiliate_id=${id})`).length,1)
    await assert.rejects(flow.activateAgreement(id,true,actor))
  })
  await t.test('commission-only continuation is explicit, unlimited and cannot silently shorten a term', async () => {
    await assert.rejects(flow.extendAgreement(id,'indefinite',false,actor))
    await flow.extendAgreement(id,'indefinite',true,actor)
    assert.equal((await flow.getAgreement(id)).partnership_end_at,null)
    assert.equal((await sql`SELECT ends_at FROM affiliate_commission_periods WHERE source='partnership' AND agreement_id=(SELECT id FROM affiliate_agreements WHERE affiliate_id=${id})`)[0].ends_at,null)
    await assert.rejects(flow.extendAgreement(id,'indefinite',true,actor))
    await assert.rejects(flow.extendAgreement(id,'2099-01-01',true,actor))
  })
  const affiliate = await db.getAffiliateById(id)
  const orderDate = new Date(Date.now()+1000).toISOString()
  const lines = [{ productId:'101',quantity:1,price:10,discount:2,giftCard:false,excluded:false },{productId:'202',quantity:1,price:50,discount:0,giftCard:false,excluded:false},{ productId:'101',quantity:1,price:100,discount:0,giftCard:true,excluded:false }]
  const order = { shopifyOrderId:'order1',email:'returning@example.invalid',orderCreatedAt:orderDate,sourceName:'web',contractLines:lines,ordersCount:99,productSubtotal:158,discountCodes:['ATHLETE'],isSubscription:false }
  await t.test('15% is calculated on eligible net products; returning customers qualify; renewal/self/tampering excluded', async () => {
    assert.equal((await ledger.creditContractOrder(order,affiliate,true)).credited,true)
    assert.equal((await ledger.creditContractOrder(order,affiliate,true)).reason,'already_processed')
    const rows = await sql`SELECT * FROM affiliate_commissions`
    assert.equal(rows.length,1); assert.equal(Number(rows[0].basis_amount),8); assert.equal(Number(rows[0].amount),1.2); assert.equal(Number(rows[0].rate),15)
    assert.equal((await sql`SELECT * FROM affiliate_customer_locks`).length,0)
    assert.equal((await ledger.creditContractOrder({...order,shopifyOrderId:'renewal',sourceName:'subscription_contract'},affiliate,true)).credited,false)
    assert.equal((await ledger.creditContractOrder({...order,shopifyOrderId:'self',email:'athlete+extra@example.invalid'},affiliate,true)).credited,false)
    assert.equal((await ledger.creditContractOrder({...order,shopifyOrderId:'unverified'},affiliate,false)).credited,false)
    const proof = referral.createReferralProof('ATHLETE', Date.now())
    assert.equal((await ledger.creditContractOrder({...order,shopifyOrderId:'order2',refProof:proof},affiliate,false)).credited,true)
  })
  let batchId
  await t.test('tiny balances batch with no minimum and remain unpaid until actual payment confirmation', async () => {
    const nextMonth = new Date(); nextMonth.setUTCMonth(nextMonth.getUTCMonth()+1,1)
    const batches = await ledger.buildContractPayouts(nextMonth)
    assert.equal(batches.length,1); assert.equal(Number(batches[0].amount),2.4); batchId=batches[0].id
    assert.equal((await ledger.buildContractPayouts(nextMonth)).length,0)
    assert.equal((await sql`SELECT DISTINCT status FROM affiliate_commissions`)[0].status,'queued')
    const portal = load('lib/affiliate-portal.ts', {'./affiliate-db':db,'./affiliate-commissions':{FALLBACK_SETTINGS:{},round2:n=>Math.round(n*100)/100,resolveSaleRate:()=>25}})
    const settings={tiers:[{key:'starter',label:'Starter',min:0,rate:15},{key:'elite',label:'Elite',min:100,rate:25}]}
    const summary=await portal.getPortalSummary({...affiliate,tier:'elite',custom_rate:25},settings)
    assert.equal(summary.rate,15);assert.equal(summary.nextTier,null);assert.equal(summary.queued,2.4);assert.equal(summary.paidTotal,0)
    assert.equal((await portal.getPortalSales('another-affiliate')).length,0)
    assert.equal((await portal.getPortalPayouts('another-affiliate')).length,0)
    await portal.updatePartnerProfile(id,{payoutMethod:'paypal',payoutEmail:''})
    assert.equal((await db.getAffiliateById(id)).payout_email,null)
    await portal.updatePartnerProfile(id,{payoutMethod:'paypal',payoutEmail:'athlete@example.invalid'})

  })
  await t.test('refunds affect only eligible products, adjust pending batch, and deduplicate', async () => {
    const input = {shopifyOrderId:'order1',shopifyRefundId:'refund1',contractLines:[{...lines[0],price:4,discount:0}]}
    assert.equal(await ledger.reverseContractOrder({...input,shopifyRefundId:'excluded',contractLines:[lines[1]]}),0)
    assert.equal(await ledger.reverseContractOrder(input),1)
    assert.equal(await ledger.reverseContractOrder(input),0)
    assert.equal(Number((await sql`SELECT amount FROM affiliate_payouts WHERE id=${batchId}`)[0].amount),1.8)
    await hq.markPayoutPaid(Number(batchId),actor,'Test fixture: simulated payment confirmation')
    await assert.rejects(hq.markPayoutPaid(Number(batchId),actor,''))
    assert.equal((await sql`SELECT DISTINCT status FROM affiliate_commissions WHERE payout_id=${batchId}`)[0].status,'paid')
    assert.equal(await ledger.reverseContractOrder({...input,shopifyRefundId:'paid-refund'}),1)
    assert.equal(Number((await sql`SELECT amount FROM affiliate_payouts WHERE id=${batchId}`)[0].amount),1.8)
    assert.equal((await sql`SELECT * FROM affiliate_refund_reviews`).length,1)
  })
  await t.test('flags prevent payment and confirmed fraud reduces an already queued batch', async () => {
    await ledger.creditContractOrder({...order,shopifyOrderId:'flagged-order'},affiliate,true)
    const nextMonth=new Date();nextMonth.setUTCMonth(nextMonth.getUTCMonth()+1,1)
    const batches=await ledger.buildContractPayouts(nextMonth), batch=Number(batches[0].id)
    await fraud.raiseFlag('flagged-order',id,'self_purchase','Synthetic local fixture')
    await assert.rejects(hq.markPayoutPaid(batch,actor,''))
    const flag=(await sql`SELECT id FROM affiliate_fraud_flags WHERE shopify_order_id='flagged-order'`)[0]
    assert.equal((await fraud.resolveFlag(Number(flag.id),'confirmed',actor)).reversed,1)
    assert.equal(Number((await sql`SELECT amount FROM affiliate_payouts WHERE id=${batch}`)[0].amount),0)
    await assert.rejects(hq.markPayoutPaid(batch,actor,''))
    await hq.updatePartner(id,{notes:'local test'},['motion'])
    assert.equal(Number((await db.getAffiliateById(id)).custom_rate),15)
    await assert.rejects(hq.updatePartner(id,{customRate:'25'},['motion']))
  })
  await t.test('termination preserves the 30-day tail and later promotional use without filling inactive gaps', async () => {
    const lastDay=new Date(Date.now()+10*86400000).toISOString().slice(0,10)
    await flow.endAgreement(id,lastDay,true,actor)
    assert.equal((await flow.getAgreement(id)).state,'ended')
    assert.ok((await sql`SELECT ends_at FROM affiliate_commission_periods WHERE source='partnership' AND agreement_id=(SELECT id FROM affiliate_agreements WHERE affiliate_id=${id})`)[0].ends_at)
    await assert.rejects(flow.extendAgreement(id,'indefinite',true,actor))
    await assert.rejects(flow.recordPromotionalUse(id,'2000-01-01','old invalid use',actor))
    await flow.recordPromotionalUse(id,new Date().toISOString().slice(0,10),'Test campaign actual use',actor)
    assert.equal((await sql`SELECT * FROM affiliate_commission_periods WHERE agreement_id=(SELECT id FROM affiliate_agreements WHERE affiliate_id=${id})`).length,2)
  })
})


test('one-time sign-in codes are atomic, expire, throttle guesses and revoke sessions', async t => {
  const database=new PGlite();await database.waitReady;t.after(()=>database.close())
  const sql=async(parts,...params)=>(await database.query(parts.reduce((s,p,i)=>s+(i?`$${i}`:'')+p,''),params)).rows
  const db=load('lib/affiliate-db.ts',{'@neondatabase/serverless':{neon:()=>sql}})
  const auth=load('lib/affiliate-auth.ts',{'./affiliate-db':db,'./standard-affiliate':{activateStandardAfterLogin:async()=>{}}})
  await db.ensureAffiliateSchema()
  await sql`INSERT INTO affiliates (id,code,email,status) VALUES ('auth-test','AUTHTEST','auth@example.invalid','approved')`
  const old=await auth.issueLoginCode('auth@example.invalid'),current=await auth.issueLoginCode('auth@example.invalid')
  assert.equal(await auth.verifyLoginCode('auth@example.invalid',old.code),null)
  assert.equal(await auth.verifyLoginCode('auth@example.invalid','bad'+current.code),null)
  const attempts=await Promise.all(Array.from({length:8},()=>auth.verifyLoginCode('auth@example.invalid',current.code)))
  assert.equal(attempts.filter(Boolean).length,1,'Only one concurrent request may consume the code')
  const token=attempts.find(Boolean)
  assert.equal((await auth.getAffiliateBySessionToken(token)).id,'auth-test')
  assert.equal((await sql`SELECT token_hash FROM affiliate_sessions`)[0].token_hash,auth.sha256(token))
  await auth.destroySession(token);assert.equal(await auth.getAffiliateBySessionToken(token),null)
  const locked=await auth.issueLoginCode('auth@example.invalid')
  const wrong=locked.code==='000000'?'999999':'000000'
  for(let i=0;i<5;i++)assert.equal(await auth.verifyLoginCode('auth@example.invalid',wrong),null)
  assert.equal(await auth.verifyLoginCode('auth@example.invalid',locked.code),null)
  const expired=await auth.issueLoginCode('auth@example.invalid')
  await sql`UPDATE affiliate_login_codes SET expires_at=now()-interval '1 minute' WHERE used_at IS NULL`
  assert.equal(await auth.verifyLoginCode('auth@example.invalid',expired.code),null)
  assert.equal((await auth.issueLoginCode('auth@example.invalid')).status,'sent')
  assert.equal((await auth.issueLoginCode('auth@example.invalid')).status,'throttled')
  assert.equal((await auth.issueLoginCode('unknown@example.invalid')).status,'unknown')
})

test('standard approval never reuses an old application signature and preserves the 15% ledger rules', async t => {
  const database=new PGlite();await database.waitReady;t.after(()=>database.close())
  const sql=async(parts,...params)=>(await database.query(parts.reduce((s,p,i)=>s+(i?`$${i}`:'')+p,''),params)).rows
  const db=load('lib/affiliate-db.ts',{'@neondatabase/serverless':{neon:()=>sql}})
  const standard=load('lib/standard-affiliate.ts',{'./affiliate-db':db,'./athlete-contract':contract,'./standard-affiliate-terms':standardTerms})
  const flow=load('lib/athlete-contract-db.ts',{'./affiliate-db':db,'./athlete-contract':contract})
  const ledger=load('lib/contract-commissions.ts',{'./affiliate-db':db,'./athlete-contract-db':flow,'./athlete-contract':contract,'./contract-referral':referral,'./standard-affiliate':standard})
  await db.ensureAffiliateSchema()
  await sql`INSERT INTO affiliates (id,code,email,first_name,last_name,status,program_version,application_consent,w9_on_file,payout_method,payout_email)
    VALUES ('old','OLDAPPLICATION','old@example.invalid','Test','Athlete','pending',${terms.CONTRACT_PROGRAM},${JSON.stringify(contract.applicationConsent(consent,'Test Athlete'))}::jsonb,true,'paypal','old@example.invalid'),
    ('denied','DENIED','denied@example.invalid','Test','Denied','denied','bixgrow_v1',NULL,false,NULL,NULL)`
  await assert.rejects(standard.approveStandardApplicant('denied','admin@example.invalid'))
  await standard.approveStandardApplicant('old','admin@example.invalid')
  await assert.rejects(standard.approveStandardApplicant('old','admin@example.invalid'))
  let a=await flow.getAgreement('old'),partner=await db.getAffiliateById('old')
  assert.equal(partner.status,'approved');assert.equal(a.state,'offered');assert.equal(a.athlete_signature,null);assert.equal(a.company_signature,null)
  await standard.activateStandardAfterLogin('old')
  assert.equal((await flow.getAgreement('old')).state,'offered','Login alone does not accept new terms for an old applicant')
  const input={...consent,hash:a.document_hash}
  for(const bad of [{hash:'old'},{signature:'Another Person'},{adult:false},{agree:false},{electronicConsent:false},{extensionConsent:false}]) await assert.rejects(standard.signStandardAgreement('old',{...input,...bad},{userAgent:'local test'}))
  const order={shopifyOrderId:'standard1',email:'customer@example.invalid',orderCreatedAt:new Date(Date.now()+1000).toISOString(),sourceName:'web',contractLines:[{productId:'101',quantity:1,price:10,discount:2,giftCard:false,excluded:false}],ordersCount:5,productSubtotal:8,discountCodes:['OLDAPPLICATION'],isSubscription:false}
  assert.equal((await ledger.creditContractOrder(order,partner,true)).reason,'contract_not_active')
  await standard.signStandardAgreement('old',input,{userAgent:'local nonbinding test'})
  a=await flow.getAgreement('old');assert.equal(a.state,'active');assert.equal(a.company_signature,null);assert.equal(a.partnership_end_at,null)
  assert.equal(standard.validStandardAcceptance(a),true)
  assert.equal(standard.validStandardAcceptance({...a,document_hash:'tampered'}),false)
  assert.equal(standard.validStandardAcceptance({...a,athlete_signature:{...a.athlete_signature,emailVerifiedAt:null}}),false)
  await assert.rejects(standard.signStandardAgreement('old',input,{userAgent:'replay'}))
  await standard.activateStandardAfterLogin('old')
  assert.equal((await sql`SELECT * FROM affiliate_commission_periods`).length,1)
  assert.equal((await ledger.creditContractOrder(order,partner,true)).credited,true)
  assert.equal((await ledger.creditContractOrder(order,partner,true)).reason,'already_processed')
  assert.equal(Number((await sql`SELECT amount FROM affiliate_commissions`)[0].amount),1.2)
  for(const [i,delta] of [{sourceName:'subscription_contract'},{wholesale:true},{email:'old+alias@example.invalid'},{orderCreatedAt:'2000-01-01'}].entries()) assert.equal((await ledger.creditContractOrder({...order,...delta,shopifyOrderId:'invalid'+i},partner,true)).credited,false)
  assert.equal((await ledger.creditContractOrder({...order,shopifyOrderId:'forged',refProof:'fake'},partner,false)).credited,false)
  const next=new Date();next.setUTCMonth(next.getUTCMonth()+1,1)
  const batches=await ledger.buildContractPayouts(next);assert.equal(batches.length,1);assert.equal(Number(batches[0].amount),1.2);assert.equal((await sql`SELECT status FROM affiliate_payouts WHERE id=${batches[0].id}`)[0].status,'pending')
  await ledger.reverseContractOrder({shopifyOrderId:'standard1',shopifyRefundId:'refund-std',contractLines:[{...order.contractLines[0],price:4,discount:0}]})
  assert.equal(Number((await sql`SELECT amount FROM affiliate_payouts`)[0].amount),.6)
  await flow.endAgreement('old',new Date(Date.now()+10*86400000).toISOString().slice(0,10),true,'admin@example.invalid')
  assert.ok((await sql`SELECT ends_at FROM affiliate_commission_periods`)[0].ends_at)
})
