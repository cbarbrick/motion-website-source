import test from 'node:test'
import assert from 'node:assert/strict'
import { createPurchaseEntryReader as createProductionReader, getPurchaseEntryEstimate } from '../lib/shopify-entry-estimates.ts'
// Identity/pagination fixtures isolate the reader from the audited historic order IDs.
const createPurchaseEntryReader = (config, fetch, now) => createProductionReader(config, fetch, now, () => 50)
const now=()=>Date.parse('2026-11-10T17:00:00Z')
const config={clientId:'fixture-id',clientSecret:'fixture-secret'}
const json=x=>new Response(JSON.stringify(x))
const page=(nodes,after=null)=>({nodes,pageInfo:{hasNextPage:after!==null,endCursor:after}})
const line=(id='l',amount='25.17',subscription=true)=>({id,currentQuantity:1,isGiftCard:false,sellingPlan:subscription?{name:'Monthly'}:null,product:{id:'product'},priceAfterAllDiscountsBeforeTaxesSet:{shopMoney:{amount,currencyCode:'USD'}}})
const order=(id='one',email='buyer.name@gmail.com')=>({id,email,customer:null,createdAt:'2026-10-01',test:false,cancelledAt:null,displayFinancialStatus:'PAID',lineItems:page([line()])})
const auth={access_token:'fixture-token',expires_in:3600,scope:'read_orders,read_all_orders,read_customers'}
test('reads all pages and line pages, matches Gmail aliases and ignores other customers',async()=>{
  let queries=0
  const reader=createPurchaseEntryReader(config,async (url,options)=>{
    assert.equal(options.cache,'no-store');assert.equal(options.redirect,'error')
    assert.equal(new URL(url).hostname,'xj6z14-1c.myshopify.com')
    if(url.endsWith('access_token'))return json(auth)
    queries++
    const request=JSON.parse(options.body)
    assert.equal(options.headers['X-Shopify-Access-Token'],'fixture-token')
    if(request.query.includes('query EntryCustomers'))return json({data:{customers:page([])}})
    if(request.query.includes('query EntryOrderLines')) {
      assert.ok(['one','two'].includes(request.variables.id),'Never read another customer’s items')
      const lines=request.variables.id==='one'?(request.variables.after?page([line('extra','9.99',false)]):page([line()],'line2')):page([line()])
      return json({data:{order:{id:request.variables.id,email:'buyername+shop@gmail.com',customer:null,lineItems:lines}}})
    }
    assert.ok(!request.query.includes('lineItems'),'Broad alias scans only fetch lightweight order headers')
    assert.equal(request.variables.query,'email:b* test:false')
    return json({data:{orders:request.variables.after?page([order('two','buyername@gmail.com')]):page([{...order(),lineItems:page([line()],'line2')},order('other','bob@gmail.com')],'orders2')}})
  },now)
  const result=await reader('buyer.name@gmail.com')
  assert.equal(result.entries,3000)
  assert.equal(result.orderCount,2)
  assert.equal(queries,6)
})
test('requires complete order-history scope instead of returning a 60-day partial estimate',async()=>{
  let calls=0
  const reader=createPurchaseEntryReader(config,async()=>{calls++;return json({...auth,scope:'read_orders'})},now)
  assert.equal((await reader('buyer@gmail.com')).status,'unavailable');assert.equal(calls,1)
})
test('empty complete history is zero, but failed, repeated or capped pages are unavailable',async()=>{
  for(const mode of ['empty','error','repeated','capped']){
    let pages=0
    const reader=createPurchaseEntryReader(config,async(url,options)=>url.endsWith('access_token')?json(auth):JSON.parse(options.body).query.includes('query EntryCustomers')?json({data:{customers:page([])}}):mode==='error'?json({errors:[{message:'PRIVATE'}]}):json({data:{orders:page([],mode==='repeated'?'same':mode==='capped'?`page-${++pages}`:null)}}),now)
    const result=await reader('buyer@company.test')
    assert.equal(result.status,mode==='empty'?'available':'unavailable')
    assert.ok(!JSON.stringify(result).includes('PRIVATE'))
  }
})
test('order line continuation must retain the verified owner',async()=>{
  const reader=createPurchaseEntryReader(config,async(url,options)=>{
    if(url.endsWith('access_token'))return json(auth)
    if(JSON.parse(options.body).query.includes('query EntryCustomers'))return json({data:{customers:page([])}})
    if(JSON.parse(options.body).query.includes('query EntryOrderLines'))return json({data:{order:{id:'one',email:'other@gmail.com',lineItems:page([line()])}}})
    return json({data:{orders:page([{...order(),lineItems:page([line()],'next')}])}})
  },now)
  assert.equal((await reader('buyer.name@gmail.com')).status,'unavailable')
})

const profile=(email='buyername@gmail.com',id='1')=>({id:`gid://shopify/Customer/${id}`,defaultEmailAddress:email?{emailAddress:email}:null})
function matchingReader({orders,profiles=[],emailOrders=orders.filter(o=>o.email),alterLines=o=>o,alterCustomerPage=p=>p}) {
  const lineReads=[]
  const read=createPurchaseEntryReader(config,async(url,options)=>{
    if(url.endsWith('access_token'))return json(auth)
    const {query,variables:v}=JSON.parse(options.body)
    if(query.includes('query EntryCustomers'))return json({data:{customers:alterCustomerPage(page(profiles))}})
    if(query.includes('query EntryOrderLines')) {lineReads.push(v.id);return json({data:{order:alterLines(orders.find(o=>o.id===v.id))}})}
    return json({data:{orders:page(v.query.startsWith('customer_id:')?orders.filter(o=>`customer_id:${o.customer?.id.split('/').at(-1)} test:false`===v.query):emailOrders)}})
  },now)
  return {read,lineReads}
}
test('recovers a subscription and later purchase with no checkout emails from the matching customer profile',async()=>{
  const p=profile('buyer.name+store@gmail.com')
  const orders=[{...order('subscription',null),customer:p},{...order('later',null),customer:p,createdAt:'2026-10-02',lineItems:page([line('merch','10.99',false)])}]
  const {read,lineReads}=matchingReader({orders,profiles:[profile('someoneelse@gmail.com','2'),p]})
  const result=await read('buyername@gmail.com')
  assert.equal(result.entries,1750);assert.equal(result.orderCount,2)
  assert.deepEqual(lineReads,['subscription','later'])
})
test('overlapping email and customer searches count each order once and never override another checkout email',async()=>{
  const p=profile()
  const orders=[{...order('subscription'),customer:p},{...order('missing',null),customer:p},{...order('other','other@gmail.com'),customer:p}]
  const {read,lineReads}=matchingReader({orders,profiles:[p]})
  const result=await read('buyername@gmail.com')
  assert.equal(result.orderCount,2);assert.equal(result.entries,2500)
  assert.ok(!lineReads.includes('other'))
})
test('phone-only profiles use one unambiguous historical checkout inbox on the same customer ID',async()=>{
  const p=profile(null)
  const orders=[{...order('old'),customer:p,createdAt:'2026-08-01'},{...order('missing',null),customer:p,lineItems:page([line('one-time','12.00',false)])}]
  const {read}=matchingReader({orders})
  const result=await read('buyername@gmail.com')
  assert.equal(result.entries,600);assert.equal(result.orderCount,1);assert.equal(result.subscriberSince,'2026-08-01')
})
test('conflicting historical emails and unrelated customer profiles never identify a missing-email order',async()=>{
  const p=profile(null)
  const orders=[{...order('own'),customer:p},{...order('other','other@gmail.com'),customer:p},{...order('missing',null),customer:p},{...order('unrelated',null),customer:profile('other@gmail.com','2')}]
  const {read,lineReads}=matchingReader({orders,profiles:[profile('other@gmail.com','2')]})
  assert.equal((await read('buyername@gmail.com')).orderCount,1)
  assert.deepEqual(lineReads,['own'])
})
test('a changed customer or incomplete customer page fails closed instead of showing a partial total',async()=>{
  const p=profile();const orders=[{...order('missing',null),customer:p}]
  const changed=matchingReader({orders,profiles:[p],alterLines:o=>({...o,customer:profile('other@gmail.com')})})
  assert.equal((await changed.read('buyername@gmail.com')).status,'unavailable')
  const incomplete=matchingReader({orders,profiles:[p],alterCustomerPage:p=>({...p,pageInfo:{hasNextPage:true,endCursor:'repeated'}})})
  assert.equal((await incomplete.read('buyername@gmail.com')).status,'unavailable')
})
test('customer read access is required for complete estimates',async()=>{
  let calls=0
  const read=createPurchaseEntryReader(config,async()=>{calls++;return json({...auth,scope:'read_orders,read_all_orders'})},now)
  assert.equal((await read('buyer@gmail.com')).status,'unavailable');assert.equal(calls,1)
})
test('a tokenized domain search can exceed 5,000 records without losing a late matching order',async()=>{
  let pages=0
  const read=createPurchaseEntryReader(config,async(url,options)=>{
    if(url.endsWith('access_token'))return json(auth)
    const {query}=JSON.parse(options.body)
    if(query.includes('query EntryCustomers'))return json({data:{customers:page([])}})
    if(query.includes('query EntryOrderLines'))return json({data:{order:order('match','g.person@gmail.com')}})
    const n=pages++
    const nodes=Array.from({length:250},(_,i)=>order(`unrelated-${n}-${i}`,'unrelated@gmail.com'))
    if(n===24)nodes[249]=order('match','g.person@gmail.com')
    return json({data:{orders:page(nodes,n<24?`next-${n}`:null)}})
  },now)
  const result=await read('gperson@gmail.com')
  assert.equal(result.status,'available');assert.equal(result.entries,1250);assert.equal(result.orderCount,1)
})
test('unconfigured reader and invalid identities never use the network',async t=>{
  const previous=[process.env.SHOPIFY_ENTRIES_CLIENT_ID,process.env.SHOPIFY_ENTRIES_CLIENT_SECRET]
  delete process.env.SHOPIFY_ENTRIES_CLIENT_ID;delete process.env.SHOPIFY_ENTRIES_CLIENT_SECRET
  t.after(()=>{for(const [i,k]of ['SHOPIFY_ENTRIES_CLIENT_ID','SHOPIFY_ENTRIES_CLIENT_SECRET'].entries())if(previous[i]===undefined)delete process.env[k];else process.env[k]=previous[i]})
  assert.equal((await getPurchaseEntryEstimate('buyer@gmail.com')).status,'not_configured')
  assert.equal((await createPurchaseEntryReader(config,async()=>assert.fail('Unexpected network'))('bad')).status,'unavailable')
})
