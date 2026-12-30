import {test} from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import {readFileSync} from 'node:fs'

const sw=readFileSync(new URL('../web/sw.js',import.meta.url),'utf8')
const scope='https://example.test/Echo-Local/'
const prefix='echo-local-'+scope+'-'
function browser(){
 const tabs=[],storage=new Map()
 const url=path=>new URL(path,scope).href
 const cache=key=>{
  if(!storage.has(key))storage.set(key,new Map())
  return storage.get(key)
 }
 function worker(revision,missing){
  const events={},urls=[],messages=[]
  let switched=0
  const self={
   registration:{scope},
   addEventListener:(name,listener)=>{events[name]=listener},
   clients:{matchAll:async()=>tabs,claim:async()=>{}},
   skipWaiting:async()=>{switched++}
  }
  const caches={
   keys:async()=>[...storage.keys()],
   delete:async key=>storage.delete(key),
   open:async key=>({
    addAll:async requests=>{
     for(const req of requests){
      urls.push(req.url)
      if(missing&&req.url.endsWith(missing))throw Error('offline')
      cache(key).set(req.url,revision)
     }
    },
    match:async path=>{
     const response=cache(key).get(url(path.url||path).split('?')[0])
     return response instanceof Response?response.clone():response
    },
    put:async (path,response)=>cache(key).set(url(path),response)
   })
  }
  const req=class {constructor(path){this.url=url(path)}}
  const script=sw.replace(/uiRevision='[^']*'/,"uiRevision='"+revision+"'")
  vm.runInNewContext(script,{self,caches,URL,Response,Request:req,fetch:async()=>{throw Error('cache miss')}})
  async function send(name,params={}){
   let finish
   const capture=p=>{finish=p}
   events[name]({...params,waitUntil:capture,respondWith:capture})
   return finish
  }
  return {urls,messages,install:()=>send('install'),activate:()=>send('activate'),switched:()=>switched,
   fetch:(clientId,path,mode='cors',resultingClientId='')=>send('fetch',{clientId,resultingClientId,request:{method:'GET',url:url(path),mode}}),
   check:(path='update.html')=>send('message',{data:'check-update',source:{url:url(path),postMessage:m=>messages.push(m)}})}
 }
 return {worker,tabs,cache,storage}
}
test('M4A decoder and import UI install before switching, without speech models',async()=>{
 const app=browser().worker('A')
 await app.install()
 for(const path of ['index.html','imports.mjs','app.js','decode-worker.mjs','codec/decoder.mjs','codec/decoder.wasm','import-audio.mjs']){
  assert.ok(app.urls.includes(scope+path),path)
 }
 assert.ok(!app.urls.some(url=>/whisper\/|encoder_model_quantized|update\.html|traineddata/.test(url)))
 assert.equal(app.switched(),1)
 await app.check('index.html')
 assert.deepEqual(app.messages,[])
 await app.check()
 assert.deepEqual(app.messages,['update-ready'])
})
test('A partial download leaves the previous build available',async()=>{
 const {worker}=browser()
 const old=worker('A'),broken=worker('B','decoder.wasm')
 await old.install()
 await old.activate()
 await assert.rejects(broken.install(),/offline/)
 assert.equal(broken.switched(),0)
 assert.equal(await old.fetch('new','./','navigate'),'A')
})
test('The original URL gets the new build while active notebooks keep their imports',async()=>{
 const {worker,tabs,storage,cache}=browser()
 const old=prefix+'1.0.2-old'
 cache(old).set(scope,'legacy')
 cache(old).set(scope+'decode-worker.mjs','legacy')
 cache('another-site').set('note','unrelated')
 tabs.push({id:'recording',url:scope+'?audio=open'})
 const app=worker('A')
 await app.install()
 await app.activate()
 assert.equal(await app.fetch('recording','./decode-worker.mjs?v=1.0.2'),'legacy')
 assert.equal(await app.fetch('recording','./?audio=open','navigate'),'A')
 assert.equal(await app.fetch('new','./app.js'),'A')
 tabs.push({id:'new',url:scope})
 const next=worker('B')
 await next.install()
 await next.activate()
 const restarted=worker('B')
 assert.equal(await restarted.fetch('recording','./decode-worker.mjs'),'legacy')
 assert.equal(await restarted.fetch('new','./decode-worker.mjs','cors','worker-id'),'A')
 assert.equal(await restarted.fetch('worker-id','./codec/decoder.mjs'),'A')
 assert.equal(await restarted.fetch('fresh','./','navigate'),'B')
 tabs.length=0
 const last=worker('C')
 await last.install()
 await last.activate()
 assert.ok(!storage.has(old))
 assert.equal(cache('another-site').get('note'),'unrelated')
})

const install=readFileSync(new URL('../web/install.js',import.meta.url),'utf8')
async function page({first=false,offline=false}={}){
 const window=new EventTarget(),document=new EventTarget(),sw=new EventTarget()
 const worker=()=>({postMessage(){}})
 const navigator={serviceWorker:sw,onLine:!offline}
 let reloads=0,checks=0
 sw.controller=first?null:worker()
 const registration={active:worker(),update:async()=>{checks++}}
 sw.ready=Promise.resolve(registration)
 sw.register=async()=>registration
 document.querySelector=()=>null
 document.getElementById=()=>({value:''})
 const location={hostname:'example.test',reload:()=>{reloads++}}
 vm.runInNewContext(install,{window,document,navigator,location,setInterval(){}})
 await new Promise(resolve=>setImmediate(resolve))
 return {
  change(){sw.controller=worker();sw.dispatchEvent(new Event('controllerchange'))},
  act:name=>window.dispatchEvent(new Event(name)),
  reconnect(){navigator.onLine=true;window.dispatchEvent(new Event('online'))},
  reloads:()=>reloads,checks:()=>checks
 }
}
test('Only an untouched home page follows an upgrade, once',async()=>{
 const fresh=await page({first:true})
 fresh.change()
 assert.equal(fresh.reloads(),0)
 const current=await page()
 assert.equal(current.checks(),1)
 current.change()
 current.change()
 assert.equal(current.reloads(),1)
 for(const action of ['input','pointerdown','keydown','drop','click','change','play']){
  const editing=await page()
  editing.act(action)
  editing.change()
  assert.equal(editing.reloads(),0,action)
 }
})
test('Reconnecting checks for an update without interrupting edits',async()=>{
 const opened=await page({offline:true})
 assert.equal(opened.checks(),0)
 opened.act('input')
 opened.reconnect()
 assert.equal(opened.checks(),1)
 opened.change()
 assert.equal(opened.reloads(),0)
})
