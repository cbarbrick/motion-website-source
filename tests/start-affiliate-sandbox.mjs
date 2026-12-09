// Isolated local acceptance environment. Copies source, replaces ONLY database/email transports,
// and starts the real Next app. No production database, credentials, emails or payment transfers.
import { mkdtemp, cp, readFile, writeFile, symlink, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import { spawn } from 'node:child_process'
import { PGlite } from '@electric-sql/pglite'
const root = resolve(import.meta.dirname, '..')
const appPort = Number(process.env.AFFILIATE_FIXTURE_PORT || 3199)
const bridgePort = appPort - 1
if (!Number.isInteger(appPort) || appPort < 1025 || appPort > 65535) throw new Error('Invalid fixture port')
const dir = await mkdtemp(join(tmpdir(), 'motion-affiliate-test-'))
const key = randomBytes(32).toString('hex')
const database = new PGlite(); await database.waitReady
const outbox = []
const server = createServer(async (req, res) => {
  if (req.headers['x-fixture-key'] !== key && req.headers.authorization !== `Bearer ${key}`) { res.writeHead(403); res.end(); return }
  try {
    const chunks=[];for await(const c of req) chunks.push(c)
    const body=chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {}
    res.setHeader('Content-Type','application/json')
    if (req.url === '/sql') res.end(JSON.stringify((await database.query(body.query,body.params || [])).rows))
    else if (req.url === '/emails' && req.method === 'POST') { outbox.push(body); res.end(JSON.stringify({id:`fixture-${outbox.length}`})) }
    else if (req.url === '/outbox') res.end(JSON.stringify(outbox))
    else { res.writeHead(404);res.end('{}') }
  } catch(e) { res.writeHead(500);res.end(JSON.stringify({error:e.message})) }
})
await new Promise(r=>server.listen(bridgePort,'127.0.0.1',r))
for(const name of ['app','components','lib','styles']) {
  try { await cp(join(root,name),join(dir,name),{recursive:true}) } catch(e) {if(e.code!=='ENOENT')throw e}
}
for(const name of ['package.json','tsconfig.json','next.config.ts','postcss.config.mjs','next-env.d.ts','proxy.ts','middleware.ts']) {
  try { await cp(join(root,name),join(dir,name)) } catch(e) {if(e.code!=='ENOENT')throw e}
}
await symlink(join(root,'node_modules'),join(dir,'node_modules'),'dir')
await symlink(join(root,'public'),join(dir,'public'),'dir')
const dbFile=join(dir,'lib/affiliate-db.ts')
await writeFile(dbFile,(await readFile(dbFile,'utf8')).replace("from '@neondatabase/serverless'","from './local-fixture-sql'"))
await writeFile(join(dir,'lib/local-fixture-sql.ts'),`export function neon(_url: string) { return async (parts: TemplateStringsArray, ...params: unknown[]) => {
 const query = parts.reduce((s,part,i)=>s+(i?'$'+i:'')+part,'');
 const response = await fetch('http://127.0.0.1:${bridgePort}/sql',{method:'POST',headers:{'content-type':'application/json','x-fixture-key':${JSON.stringify(key)}},body:JSON.stringify({query,params}),cache:'no-store'});
 const body=await response.json(); if(!response.ok)throw new Error(body.error);return body;
} }`)
const securityFile=join(dir,'lib/form-security.ts')
await writeFile(securityFile,(await readFile(securityFile,'utf8')).replace("from '@neondatabase/serverless'","from './local-fixture-sql'"))
const emailFile=join(dir,'lib/affiliate-email.ts')
await writeFile(emailFile,(await readFile(emailFile,'utf8')).replace('https://api.resend.com/emails',`http://127.0.0.1:${bridgePort}/emails`))
// A conspicuous test notice belongs only to this disposable copy.
const layout=join(dir,'app/layout.tsx')
let layoutText=await readFile(layout,'utf8')
layoutText=layoutText.replace('{children}',`<div style={{background:'#84220c',color:'white',textAlign:'center',padding:8,fontSize:12}}>LOCAL TEST ONLY. Fictional accounts, nonbinding signatures, no emails or money sent.</div>{children}`)
await writeFile(layout,layoutText)
const env={PATH:process.env.PATH,HOME:process.env.HOME,TMPDIR:process.env.TMPDIR,NODE_ENV:'development',DATABASE_URL:'isolated-fixture-only',AFFILIATE_SESSION_SECRET:key,RESEND_API_KEY:key,AFFILIATE_ADMIN_EMAILS:'admin@example.invalid',AFFILIATE_ADMIN_EMAIL:'admin@example.invalid',NEXT_PUBLIC_SITE_URL:`http://127.0.0.1:${appPort}`,SHOPIFY_WEBHOOK_SECRET:key,CRON_SECRET:key,NEXT_TELEMETRY_DISABLED:'1'}
await mkdir(join(root,'docs/testing'),{recursive:true})
await writeFile('/tmp/motion-affiliate-fixture.json',JSON.stringify({dir,key,base:`http://127.0.0.1:${appPort}`,bridge:`http://127.0.0.1:${bridgePort}`}),{mode:0o600})
const child=spawn(process.execPath,[join(root,'node_modules/next/dist/bin/next'),'dev','--webpack','--hostname','127.0.0.1','--port',String(appPort)],{cwd:dir,env,stdio:'inherit'})
console.log(`Isolated fixture app: http://127.0.0.1:${appPort}; copy: ${dir}`)
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>child.kill(signal))
child.on('exit',async code=>{server.close();await database.close();process.exit(code || 0)})
