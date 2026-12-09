import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

const require = createRequire(import.meta.url)
function load(file, mocks = {}, env = {}, globals = {}) {
  const exports = {}
  const source = ts.transpileModule(readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText
  runInNewContext(source, {
    exports, Request, Response, URL, TextDecoder, AbortSignal, Buffer, Event,
    process: { env }, console: { error() {} },
    require: name => name === 'server-only' ? {} : name in mocks ? mocks[name] : require(name),
    ...globals,
  })
  return exports
}
const request = (email = 'customer@example.invalid', extra = {}) => new Request('https://www.motionpouches.com/api/giveaway/subscribe', {
  method: 'POST', headers: { origin: 'https://www.motionpouches.com', 'content-type': 'application/json' },
  body: JSON.stringify({ email, emailConsent: true, ...extra }),
})
function fixture() {
  const calls = [], counts = new Map()
  let available = true
  const env = { NODE_ENV: 'production', SUPPORT_SESSION_SECRET: 'a'.repeat(64) }
  const security = load('lib/form-security.ts', {}, env)
  const mocks = {
    '@/lib/form-security': security,
    '@/lib/support-http': { supportClientKey: () => '192.0.2.42' },
    '@/lib/support-code-store': {
      supportCodeStoreConfigured: () => true,
      getSupportCodeStore: async () => {
        if (!available) throw new Error('PRIVATE STORE DETAILS')
        return { limit: async (hash, maximum, windowMs) => {
          calls.push({ hash, maximum, windowMs })
          const hits = (counts.get(hash) || 0) + 1
          counts.set(hash, hits)
          return hits <= maximum
        } }
      },
    },
  }
  return { calls, counts, env, security, mocks, outage: () => { available = false },
    instance: () => load('lib/signup-rate-limit.ts', mocks, env),
  }
}


test('Black Friday signup requires explicit channel consent and ignores browser list/clock input', async () => {
 const f = fixture(), calls = [];
 const route = load('app/api/black-friday/subscribe/route.ts', {
  '@/lib/form-security': f.security, '@/lib/signup-rate-limit': f.instance(),
  '@/lib/klaviyo-server': { klaviyoServerSubscribe: async data => { calls.push(data); return { ok: true } } },
 }, { ...f.env, NEXT_PUBLIC_KLAVIYO_LIST_ID: 'newsletter' });
 assert.equal((await route.POST(request('user@example.invalid', { emailConsent: false }))).status, 400);
 assert.equal((await route.POST(request('user@example.invalid', { smsConsent: true }))).status, 400);
 assert.equal((await route.POST(request('user@example.invalid', { phone: '+12025550123', smsConsent: false }))).status, 400);
 assert.equal(calls.length, 0);
 assert.equal((await route.POST(request('User@example.invalid', { existing: true, listId: 'untrusted', preview: 'friday' }))).status, 200);
 assert.equal(calls[0].listId, 'newsletter');
 assert.equal(calls[0].email, 'user@example.invalid');
 assert.equal(calls[0].phone, undefined);
 assert.match(calls[0].source, /^BF2026 bf-v1 .* existing email$/);
 assert.equal((await route.POST(request('User@example.invalid', { smsConsent: true, phone: '+12025550123' }))).status, 200);
 assert.equal(calls[1].phone, '+12025550123');
 assert.match(calls[1].source, /new email\+sms$/);
});
test('Black Friday signup fails visibly when the provider rejects the request', async () => {
 const f=fixture();
 const route=load('app/api/black-friday/subscribe/route.ts', {
  '@/lib/form-security': f.security, '@/lib/signup-rate-limit': f.instance(),
  '@/lib/klaviyo-server': { klaviyoServerSubscribe: async () => ({ ok:false, error:'private provider detail' }) },
 }, { ...f.env, NEXT_PUBLIC_KLAVIYO_LIST_ID:'newsletter' });
 const response=await route.POST(request());
 assert.equal(response.status,503);
 assert.equal((await response.json()).ok,false);
});
test('Production ignores review clock and keeps unverified bonus promises disabled', () => {
 const campaign=load('lib/black-friday/black-friday.ts', { '../shop-selection': load('lib/shop-selection.ts') });
 const before=Date.now();
 const props=campaign.previewProps({ preview:'friday', customer:'existing' });
 assert.equal(props.preview,'actual');
 assert.ok(props.initialNow >= before && props.initialNow <= Date.now());
 assert.equal(props.existing,true);
 for (const at of ['2026-11-27T17:01:00Z','2026-11-30T18:00:00Z']) assert.equal(campaign.campaignState(Date.parse(at)).activeDrop,null);
});
