import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash,webcrypto} from 'node:crypto'
import {packs} from '../web/open-models.mjs'
import {classificationPrompt,labelFor,studyWeights,weights} from '../web/lesson-adapter.mjs'

const root=new URL('../web/',import.meta.url)
const read=m=>readFileSync(new URL(weights[m.id].file,root))
const expected={
 'Qwen3.5-0.8B':['study-q08.gguf','qwen35',23,3584,1024],
 'Qwen3.5-2B':['study-q2.gguf','qwen35',23,6144,2048],
 'Qwen3.5-4B':['study-q4.gguf','qwen35',31,9216,2560],
 'DeepSeek-R1-Distill-Qwen-1.5B':['study-r1.gguf','qwen2',27,8960,1536]
}

test('Prompt matches the training template and strips special-token delimiters',()=>{
 const prefix='筆記分類：A課堂知識，B作業待辦，C會議決議，D其他。只填一個英文字母。筆記：'
 assert.equal(classificationPrompt('  下週\n  要交\t 作業。  '),prefix+'下週 要交 作業。　類別：')
 assert.equal(classificationPrompt('<|課程｜> <報告>'),prefix+'課程 報告　類別：')
 assert.equal(classificationPrompt('𠮷'.repeat(120)),prefix+'𠮷'.repeat(120)+'　類別：')
})
test('Reject missing content, punctuation and overlong notes before inference',()=>{
 for(const s of [null,undefined,9,true,['作業'],{toString:()=> '作業'},'', ' \n\t ', '｜|<>', '……！🙂？', '字'.repeat(121), '𠮷'.repeat(121)])
  assert.throws(()=>classificationPrompt(s),/120/)
})
test('Only the three known completions produce tags, with D meaning abstain',()=>{
 for(const [token,tag] of [['A','課堂知識'],['B','作業待辦'],['C','會議決議']])
  assert.equal(labelFor(' \n'+token+'\t'),tag)
 for(const token of ['D',' D ','','E','a','Ｚ','A。','AB','B 作業待辦','A\nC',null,undefined,['A'],{toString:()=> 'B'}])
  assert.equal(labelFor(token),'')
})

test('Each installed base has its own correctly pinned adapter and real SHA-256',()=>{
 const keys=Object.keys(expected).sort()
 assert.deepEqual(Object.keys(weights).sort(),keys)
 assert.deepEqual(packs.map(m=>m.id).sort(),keys)
 assert.equal(new Set(packs.map(m=>weights[m.id].hash)).size,4)
 for(const m of packs){
  const spec=weights[m.id]
  assert.equal(spec.file,expected[m.id][0])
  assert.match(spec.base,/^[a-f0-9]{64}$/)
  assert.equal(spec.base,m.sha)
  assert.equal(spec.hash,createHash('sha256').update(read(m)).digest('hex'))
 }
})

// Read only the GGUF layout emitted by this release. Confirm rank and layer
// independently of the manifest, including 0.8B and 2B which share a layer index.
for(const m of packs)test(m.id+' contains only the matching rank-four FP16 projection pair',()=>{
 const buf=read(m),[,arch,layer,input,output]=expected[m.id]
 let at=4
 const u32=()=>{const n=buf.readUInt32LE(at);at+=4;return n}
 const u64=()=>{const n=buf.readBigUInt64LE(at);at+=8;return Number(n)}
 const str=()=>{const n=u64(),s=buf.toString('utf8',at,at+n);at+=n;return s}
 assert.equal(buf.toString('ascii',0,4),'GGUF')
 assert.equal(u32(),3)
 assert.equal(u64(),2)
 assert.equal(u64(),4)
 for(const [key,value] of [['general.architecture',arch],['general.type','adapter'],['adapter.type','lora']]){
  assert.equal(str(),key);assert.equal(u32(),8);assert.equal(str(),value)
 }
 assert.equal(str(),'adapter.lora.alpha');assert.equal(u32(),6)
 assert.equal(buf.readFloatLE(at),4);at+=4
 const ranges=[]
 let bytes=0
 for(const [id,nx,ny] of [['a',input,4],['b',4,output]]){
  assert.equal(str(),'blk.'+layer+'.ffn_down.weight.lora_'+id)
  assert.equal(u32(),2)
  assert.deepEqual([u64(),u64()],[nx,ny])
  assert.equal(u32(),1)
  assert.equal(u64(),bytes)
  ranges.push([bytes,bytes+2*nx*ny])
  bytes+=2*nx*ny
 }
 const start=Math.ceil(at/32)*32
 assert.equal(buf.length,start+bytes)
 for(const [lo,hi] of ranges){
  let nonzero=false
  for(let i=start+lo;i<start+hi;i+=2){
   const bits=buf.readUInt16LE(i)
   if((bits&0x7c00)===0x7c00)assert.fail('Non-finite FP16 parameter')
   if(bits&0x7fff)nonzero=true
  }
  assert.ok(nonzero)
 }
})

function intercept(t,handler){
 const fetch=globalThis.fetch
 globalThis.fetch=handler
 t.after(()=>{globalThis.fetch=fetch})
 if(!globalThis.crypto){
  globalThis.crypto=webcrypto
  t.after(()=>{delete globalThis.crypto})
 }
}
test('Read only bundled adapters, reject redirects and return the verified bytes',async t=>{
 const calls=[]
 intercept(t,async(url,opts)=>{
  assert.deepEqual(opts,{credentials:'same-origin',redirect:'error'})
  const m=packs[calls.length]
  assert.equal(url.href,new URL(expected[m.id][0],root).href)
  calls.push(url.href)
  return new Response(read(m))
 })
 for(const m of packs){
  const blob=await studyWeights(m)
  assert.equal(blob.type,'application/octet-stream')
  assert.deepEqual(Buffer.from(await blob.arrayBuffer()),read(m))
 }
 assert.equal(calls.length,4)
})
test('Unknown models, absent SHA and every wrong base pairing stop before fetch',async t=>{
 let calls=0
 intercept(t,()=>{calls++;throw Error('Unexpected fetch')})
 for(const m of [null,undefined,{},{id:'constructor'},{id:'__proto__'},{id:'toString'},{id:[packs[0].id],sha:packs[0].sha},{id:'unlisted'},{id:'../bad',sha:packs[0].sha},{id:'__proto__',sha:packs[0].sha},...packs.map(({id})=>({id}))])
  await assert.rejects(studyWeights(m),/沒有相符/)
 for(const m of packs)for(const other of packs)
  if(m!==other)await assert.rejects(studyWeights({...m,sha:other.sha}),/沒有相符/)
 assert.equal(calls,0)
})
test('Corruption, truncation, empty responses and valid-but-swapped adapters fail verification',async t=>{
 let body
 intercept(t,async()=>new Response(body))
 for(const [i,m] of packs.entries()){
  const bytes=read(m),damaged=Buffer.from(bytes)
  damaged[damaged.length-1]^=1
  for(body of [damaged,bytes.subarray(0,-1),new Uint8Array(0),read(packs[(i+1)%packs.length])])
   await assert.rejects(studyWeights(m),/未通過核對/)
 }
})
test('HTTP and connection failures never return a usable adapter',async t=>{
 let offline=false
 intercept(t,async()=>{
  if(offline)throw Error('offline')
  return new Response(read(packs[0]),{status:404})
 })
 await assert.rejects(studyWeights(packs[0]),/載入失敗/)
 offline=true
 await assert.rejects(studyWeights(packs[0]),/offline/)
})
