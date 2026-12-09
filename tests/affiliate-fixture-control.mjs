import { readFile } from 'node:fs/promises'
const f=JSON.parse(await readFile('/tmp/motion-affiliate-fixture.json','utf8'))
const cmd=process.argv[2]
if(cmd === 'outbox') {
 const out=await (await fetch(f.bridge+'/outbox',{headers:{'x-fixture-key':f.key}})).json()
 console.log(out.map(m=>({to:m.to,subject:m.subject})))
} else if(cmd === 'query') {
 const result=await fetch(f.bridge+'/sql',{method:'POST',headers:{'x-fixture-key':f.key,'content-type':'application/json'},body:JSON.stringify({query:process.argv[3],params:[]})})
 console.log(await result.json())
} else throw new Error('Use outbox or query; connects only to the isolated fixture.')
