import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {tokenFor,codes,allowed,chooseLanguage,phrases,listen,normalized,speechPresent,langName} from '../web/languages.mjs'
import {language} from '../web/whisper-fit.js'
import {transcribeTaigi} from '../web/taigi.js'
import {transcribeTurbo} from '../web/turbo.js'
const speech=n=>new Float32Array(n).fill(.05)
test('99 language IDs match this exact model, both for detection and for manual training labels',()=>{
 const cfg=JSON.parse(readFileSync(new URL('../web/whisper/generation_config.json',import.meta.url)))
 assert.equal(codes.length,99)
 assert.deepEqual(tokenFor,Object.fromEntries(Object.entries(cfg.lang_to_id).map(([tag,id])=>[tag.slice(2,-2),id])))
 assert.equal(new Set(Object.values(tokenFor)).size,99)
 for(const code of codes){
  assert.equal(language(code,'x'),code)
  assert.ok(langName(code)&&langName(code)!=='未辨識')
 }
 for(const code of ['toString','__proto__','nan','mix','yue','EN','auto']){
  assert.equal(allowed(code),false);assert.equal(language(code,'x'),null)
 }
})
test('Choose only language tokens, never default to English when no token scores exist',()=>{
 const z=new Float32Array(51865).fill(-10)
 z[0]=100;z[tokenFor.de]=20;z[tokenFor.zh]=11;z[tokenFor.en]=6
 assert.equal(chooseLanguage(z),'de')
 assert.equal(chooseLanguage(z,['zh','en']),'zh')
 assert.throws(()=>chooseLanguage([]))
})
test('Mixed mode separates a quiet second speaker without changing stored audio',()=>{
 const input=new Float32Array(75000)
 input.set(speech(29000));input.set(new Float32Array(32000).fill(.0006),40000)
 const backup=input.slice(),segments=phrases(input)
 assert.equal(segments.length,2)
 assert.equal(segments[0].length+segments[1].length,input.length)
 assert.ok(normalized(segments[1]).some(x=>x>.05))
 assert.deepEqual(input,backup)
 assert.equal(phrases(speech(80000)).length,1)
 assert.equal(speechPresent(new Float32Array(32000)),false)
})
test('All individual Whisper language selections reach transcription unchanged',async()=>{
 for(const code of codes){
  const model=async(_,params)=>{assert.equal(params.language,code);assert.equal(params.task,'transcribe');return {text:'word'}}
  assert.deepEqual((await listen(model,null,speech(3600),code,()=>false)).languages,[code])
 }
})
test('Silence stays empty, repeated output is suppressed',async()=>{
 let calls=0
 const model=async()=>{calls++;return {text:'echoechoechoechoechoecho'}}
 assert.equal((await listen(model,null,new Float32Array(16000),'en',()=>true)).text,'')
 assert.equal(calls,0)
 assert.equal((await listen(model,null,speech(32000),'en',()=>true)).text,'')
})
test('Helpers send only the chosen samples to distinct loopback endpoints and cannot follow redirects',async t=>{
 const original=globalThis.fetch
 t.after(()=>{globalThis.fetch=original})
 const events=[]
 globalThis.fetch=async(url,init)=>{
  const turbo=url.startsWith('http://127.0.0.1:8770/')
  if(!turbo)assert.ok(url.startsWith('http://127.0.0.1:8769/'))
  assert.equal(init.redirect,'error');assert.equal(init.credentials,'omit')
  if(init.method==='POST'){
   assert.equal(init.body.byteLength,8000)
   if(turbo)assert.equal(init.headers['X-Echo-Lang'],'ja')
  }
  events.push(init.method)
  return {ok:true,status:200,json:async()=>({text:'課堂',ready:true,protocol:turbo?'echo-turbo-1':'echo-taigi-1'})}
 }
 const part=speech(5000).subarray(250,2250)
 assert.equal(await transcribeTaigi(part),'課堂')
 assert.equal(await transcribeTurbo(part,'ja'),'課堂')
 await assert.rejects(transcribeTaigi(new Float32Array([NaN])))
 await assert.rejects(transcribeTurbo(part,'/malformed'))
 assert.deepEqual(events,['GET','POST','GET','POST'])
})
