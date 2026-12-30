import test from 'node:test'
import assert from 'node:assert/strict'
import {packs,remember,selectedPack,sizeLabel} from '../web/open-models.mjs'
import {cachedSize,modelFile,downloadModel} from '../web/model-cache.mjs'
test('Four distinct pinned GGUFs, with size and digest',()=>{
 assert.deepEqual(packs.map(m=>m.id),['Qwen3.5-2B','Qwen3.5-4B','DeepSeek-R1-Distill-Qwen-1.5B','Qwen3.5-0.8B'])
 assert.equal(new Set(packs.map(m=>m.sha)).size,packs.length)
 for(const m of packs){
  assert.match(m.url,/^https:\/\/huggingface\.co\/unsloth\/[\w.-]+\/resolve\/[a-f0-9]{40}\/[\w.-]+\.gguf$/)
  assert.match(m.sha,/^[a-f0-9]{64}$/)
  assert.ok(m.size>0&&m.size<3e9&&m.url.endsWith(m.id+'-Q4_K_M.gguf'))
 }
 assert.equal(sizeLabel(packs[0].size),'1.28 GB')
})
test('Manual switching persists only a known ID, with an offline fallback',()=>{
 const store=new Map()
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}})
 try{
  for(const m of packs){remember(m);assert.equal(selectedPack(),m);assert.deepEqual([...store.values()],[m.id])}
  remember({id:'unlisted'});assert.equal(selectedPack(),undefined)
  remember(null);assert.equal(store.size,0)
 }finally{delete globalThis.localStorage}
})
test('No request for missing storage, bogus paths or an offline download',async()=>{
 let calls=0
 const original=globalThis.fetch
 globalThis.fetch=()=>{calls++;throw Error()}
 try{
  assert.equal(await cachedSize(packs[0]),0)
  assert.equal(await modelFile(packs[0]),null)
  await assert.rejects(downloadModel(packs[0]),/聯網已關閉/)
  await assert.rejects(downloadModel({...packs[0],url:'https://example.org/fake.gguf'}),/固定版本/)
  await assert.rejects(cachedSize({...packs[0],id:'../other'}),/資訊不完整/)
  assert.equal(calls,0)
 }finally{globalThis.fetch=original}
})
