import test from 'node:test'
import assert from 'node:assert/strict'
import {seal,unseal,davClient} from '../web/sync-transport.mjs'

const pass='演練用途 test passphrase 2027'
const value={v:1,notes:[{text:'排練🎭 移到左側',t:65}],done:false}
const opts={folder:'https://example.invalid/dav/',name:'Drama_2-01'}
const packet=await seal(value,pass)
const reply=(status=200,text=null,etag='"v1"',extra={})=>new Response(text,{status,headers:{...(etag?{ETag:etag}:{}),...extra}})
const client=fn=>davClient(opts,fn)

test('Web Crypto round-trip uses fresh 16-byte salt and 12-byte IV each time',async()=>{
  const a=JSON.parse(packet),b=JSON.parse(await seal(value,pass))
  assert.equal(a.rounds,600000)
  assert.equal(a.kdf,'PBKDF2-SHA256')
  assert.equal(a.cipher,'AES-256-GCM')
  assert.equal(Buffer.from(a.salt,'base64').length,16)
  assert.equal(Buffer.from(a.iv,'base64').length,12)
  for(const key of ['salt','iv','data'])assert.notEqual(a[key],b[key])
  assert.ok(!packet.includes(value.notes[0].text)&&!packet.includes(pass))
  assert.deepEqual(await unseal(packet,pass),value)
})

test('reject a wrong passphrase, altered ciphertext or changed parameters',async()=>{
  await assert.rejects(unseal(packet,pass+'!'),/解密/)
  const e=JSON.parse(packet)
  const d=Buffer.from(e.data,'base64')
  d[0]^=1
  await assert.rejects(unseal(JSON.stringify({...e,data:d.toString('base64')}),pass),/解密/)
  for(const change of [{v:2},{rounds:1},{kdf:'other'},{iv:''},{salt:'junk'},{extra:1},{data:42}])
    await assert.rejects(unseal(JSON.stringify({...e,...change}),pass),/格式/)
  await assert.rejects(unseal('invalid',pass),/格式/)
})

test('bound passphrase length, JSON plaintext bytes and wire envelope size',async()=>{
  for(const p of ['12345678901','🎭'.repeat(11),' '.repeat(12),null]){
    await assert.rejects(seal(value,p),/密語/)
    await assert.rejects(unseal(packet,p),/密語/)
  }
  await assert.rejects(seal(undefined,pass),/JSON/)
  await assert.rejects(seal('字'.repeat(3*1024*1024),pass),/過大/)
  await assert.rejects(unseal('X'.repeat(12*1024*1024),pass),/過大/)
})

test('WebDAV names and folders are confined to an HTTPS folder and a safe filename',()=>{
  for(const folder of ['http://example.invalid/','https://user:secret@example.invalid/','https://x/?x/','https://x/#f/','https://x/dav','//example.invalid/','https://x/\nfoo/','https://x/\\abc/'])
    assert.throws(()=>davClient({...opts,folder},()=>{}),/HTTPS/)
  for(const name of [null,undefined,'','x'.repeat(49),'../../a','a?b','a%20b','中文','x.y'])
    assert.throws(()=>davClient({...opts,name},()=>{}),/代號/)
  assert.throws(()=>davClient(opts),/連網/)
  assert.throws(()=>davClient({...opts,user:'a:b'},()=>{}),/帳號/)
})

test('mock WebDAV creates only when missing and replaces only a matching revision',async()=>{
  const calls=[],signal=new AbortController().signal
  const dav=davClient({...opts,user:'測試',password:'dummy',signal},async(url,o)=>{
    calls.push({url,...o})
    return [reply(404),reply(201,null,'"r1"'),reply(200,packet,'"r1"'),reply(204,null,null)][calls.length-1]
  })
  assert.equal(dav.url,'https://example.invalid/dav/echo-Drama_2-01.esync')
  assert.equal(await dav.get(),null)
  assert.deepEqual(await dav.put(packet,null),{etag:'"r1"'})
  const remote=await dav.get()
  assert.deepEqual(remote,{etag:'"r1"',text:packet})
  assert.deepEqual(await dav.put(packet,remote.etag),{etag:null})
  assert.deepEqual(calls.map(c=>c.method),['GET','PUT','GET','PUT'])
  for(const c of calls){
    assert.equal(c.url,dav.url)
    assert.equal(c.signal,signal)
    assert.equal(c.redirect,'error')
    assert.equal(c.cache,'no-store')
    assert.equal(c.credentials,'omit')
    assert.equal(c.referrerPolicy,'no-referrer')
    assert.equal(c.headers.Authorization,'Basic '+Buffer.from('測試:dummy').toString('base64'))
  }
  assert.equal(calls[1].headers['If-None-Match'],'*')
  assert.equal(calls[1].headers['If-Match'],undefined)
  assert.equal(calls[3].headers['If-None-Match'],undefined)
  assert.equal(calls[3].headers['If-Match'],'"r1"')
  assert.equal(calls[3].body,packet)
})

test('no unguarded PUT, no weak or missing tags, no clear text',async()=>{
  let calls=0
  const dav=client(()=>{calls++;return reply()})
  for(const tag of [undefined,'','*','W/"v1"','v1','"x","y"','"x\r\ny"'])
    await assert.rejects(dav.put(packet,tag),/ETag/)
  await assert.rejects(dav.put(JSON.stringify(value),null),/格式/)
  assert.equal(calls,0)
  for(const tag of [null,'*','W/"v1"','one'])
    await assert.rejects(client(()=>reply(200,packet,tag)).get(),/ETag/)
})

test('HTTP conflicts return a stable code and never retry the write',async()=>{
  for(const status of [409,412]){
    let calls=0
    const dav=client(()=>{calls++;return reply(status)})
    await assert.rejects(dav.put(packet,'"prev"'),{code:'CONFLICT'})
    assert.equal(calls,1)
  }
  for(const status of [302,401,403,404,405,500,207]){
    await assert.rejects(client(()=>reply(status)).put(packet,null))
    if(status!==404)await assert.rejects(client(()=>reply(status)).get())
  }
  await assert.rejects(client(()=>({status:200,redirected:true})).get(),/導向/)
  await assert.rejects(client(()=>{throw Error('private error')}).get(),/無法連線/)
})

test('oversized, incomplete, or malformed downloads never become new empty workspaces',async()=>{
  await assert.rejects(client(()=>reply(200,packet,'"v"',{'Content-Length':'50000000'})).get(),/過大/)
  const chunk=new Uint8Array(1024*1024)
  let canceled=false
  const stream=new ReadableStream({pull(c){c.enqueue(chunk)},cancel(){canceled=true}})
  await assert.rejects(client(()=>reply(200,stream)).get(),/過大/)
  assert.equal(canceled,true)
  await assert.rejects(client(()=>reply(200,'')).get(),/格式/)
  await assert.rejects(client(()=>reply(200,new Uint8Array([255]))).get(),/讀取/)
  await assert.rejects(client(()=>reply(206,packet)).get(),/HTTP/)
})

test('an aborted network session prevents new requests',async()=>{
  const ctl=new AbortController()
  let calls=0
  const dav=davClient({...opts,signal:ctl.signal},()=>{calls++;return reply()})
  ctl.abort()
  await assert.rejects(dav.get(),/取消/)
  await assert.rejects(dav.put(packet,null),/取消/)
  assert.equal(calls,0)
})
