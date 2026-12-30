import {test} from 'node:test'
import assert from 'node:assert/strict'
import {decodeMedia,batch} from '../web/decode-media.mjs'
import {wav} from '../web/wav.mjs'
import {stageAudio} from '../web/import-audio.mjs'

const m4a=new File([Uint8Array.of(1,2,3)],'語音備忘錄.M4A')
function override(t,key,value){
 const old=Object.getOwnPropertyDescriptor(globalThis,key)
 Object.defineProperty(globalThis,key,{value,configurable:true,writable:true})
 t.after(()=>old?Object.defineProperty(globalThis,key,old):delete globalThis[key])
}
const native=class{
 decodeAudioData(bytes,ok){
  ok({sampleRate:16000,numberOfChannels:2,length:batch+100,getChannelData:n=>new Float32Array(batch+100).fill(n)})
 }
}
test('Small M4A starts without a worker and preserves the right channel and final partial block',async t=>{
 override(t,'OfflineAudioContext',native)
 const parts=await decodeMedia(m4a,new AbortController().signal)
 assert.deepEqual(parts.map(p=>p.length),[batch,100])
 assert.equal(parts[0][0],16384)
 const audio=wav([new Blob([parts[0]]),parts[1]])
 assert.equal(audio.size,44+2*(batch+100))
})
test('Native failure switches to bounded file reads, acknowledges blocks and terminates the worker',async t=>{
 let terminated=false,ack=false
 override(t,'OfflineAudioContext',class{decodeAudioData(bytes,ok,no){no()}})
 override(t,'Worker',class{
  postMessage(data){
   queueMicrotask(()=>{
    if(data?.size)this.onmessage({data:{offset:1,count:2}})
    else if(data){assert.deepEqual([...data],[2,3]);this.onmessage({data:{samples:Int16Array.of(1,2)}})}
    else{ack=true;this.onmessage({data:{status:0}})}
   })
  }
  terminate(){terminated=true}
 })
 const parts=[]
 assert.equal(await decodeMedia(m4a,new AbortController().signal,()=>{},async p=>parts.push(p)),2)
 assert.deepEqual([...parts[0]],[1,2])
 assert.ok(terminated&&ack)
})
test('A stalled native decoder falls back without requiring AbortSignal.throwIfAborted',async t=>{
 const controller=new AbortController()
 Object.defineProperty(controller.signal,'throwIfAborted',{value:undefined})
 override(t,'OfflineAudioContext',class{decodeAudioData(){return new Promise(()=>{})}})
 const defer=globalThis.setTimeout
 override(t,'setTimeout',(fn,ms)=>defer(fn,ms===12000?1:ms))
 override(t,'Worker',class{
  postMessage(data){queueMicrotask(()=>this.onmessage({data:data?{samples:Int16Array.of(123)}:{status:0}}))}
  terminate(){}
 })
 const [part]=await decodeMedia(m4a,controller.signal)
 assert.equal(part[0],123)
})
test('Cancelling a stalled worker immediately releases it and prevents a retry',async t=>{
 let terminated=false
 override(t,'Worker',class{postMessage(){} terminate(){terminated=true}})
 const controller=new AbortController()
 const result=decodeMedia(new File(['a'],'錄音.wma'),controller.signal)
 controller.abort()
 await assert.rejects(result,{name:'AbortError'})
 assert.ok(terminated)
})
test('Storage failures never invoke a second decoder or duplicate a partial recording',async t=>{
 override(t,'OfflineAudioContext',native)
 let writes=0
 await assert.rejects(decodeMedia(m4a,new AbortController().signal,()=>{},()=>{
  writes++;throw new DOMException('full','QuotaExceededError')
 }),{name:'QuotaExceededError'})
 assert.equal(writes,1)
})
test('Long recordings stage complete groups and commit the normal ordered PCM keys',async()=>{
 const pending=new Map(),result=new Map()
 const staged=stageAudio({put:(key,val)=>pending.set(key,val),progress:()=>{}})
 for(let i=0;i<25;i++)await staged.write(Int16Array.of(i))
 assert.equal(pending.size,2)
 await new Promise(resolve=>staged.commit({
  get(key){const req={};queueMicrotask(()=>req.onsuccess({target:{result:pending.get(key)}}));return req},
  delete:key=>pending.delete(key),
  put(part,key){result.set(key,part);if(result.size===25)resolve()}
 },'lesson'))
 assert.equal(pending.size,0)
 for(let i=0;i<25;i++)assert.equal(result.get('lesson:'+i)[0],i)
})
