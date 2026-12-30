import {test} from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import {readFileSync} from 'node:fs'

const sw=readFileSync(new URL('../web/sw.js',import.meta.url),'utf8')
const scope='https://example.test/Echo-Local/'
function browser(otherTabs=[]){
 const events={},urls=[],messages=[]
 let switched=0
 const self={
  registration:{scope},
  addEventListener:(name,listener)=>{events[name]=listener},
  clients:{matchAll:async()=>[{url:scope+'update.html'},...otherTabs.map(url=>({url}))]},
  skipWaiting:async()=>{switched++}
 }
 const cache={
  addAll:async requests=>{for(const req of requests)urls.push(req.url)},
  match:async path=>urls.includes(scope+path.slice(2))?'cached':undefined,
  put:async (path,response)=>{assert.equal(path,'./');assert.equal(response,'cached')}
 }
 const req=class {constructor(path){this.url=new URL(path,scope).href}}
 vm.runInNewContext(sw,{self,caches:{open:async()=>cache},URL,Request:req})
 async function send(name,params={}){
  let finish
  events[name]({...params,waitUntil:promise=>{finish=promise}})
  await finish
 }
 return {urls,messages,install:()=>send('install'),switched:()=>switched,
  check:(url=scope+'update.html')=>send('message',{data:'check-update',source:{url,postMessage:m=>messages.push(m)}})}
}
test('M4A decoder and import UI install without downloading speech models',async()=>{
 const app=browser()
 await app.install()
 for(const path of ['index.html','imports.mjs','app.js','decode-worker.mjs','codec/decoder.mjs','codec/decoder.wasm','import-audio.mjs']){
  assert.ok(app.urls.includes(scope+path),path)
 }
 assert.ok(!app.urls.some(url=>/whisper\/|encoder_model_quantized|update\.html|traineddata/.test(url)))
})
test('An update waits for active notebooks and ignores other sites on the host',async()=>{
 const open=browser([scope+'?audio=open'])
 await open.check()
 assert.deepEqual(open.messages,['close-other-tabs'])
 assert.equal(open.switched(),0)
 const saved=browser(['https://example.test/elsewhere/'])
 await saved.check(scope+'index.html')
 assert.equal(saved.switched(),0)
 await saved.check()
 assert.equal(saved.switched(),1)
 assert.deepEqual(saved.messages,['update-ready'])
})
