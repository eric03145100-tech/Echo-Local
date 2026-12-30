// cache.py prepends the file lists and hashes. Missing optional models should
// never hold up a decoder or notebook update.
const scope=self.registration.scope,prefix='echo-local-'+scope+'-'
const ui=prefix+'1.0.2-'+uiRevision,weights=prefix+'models-'+modelRevision
const optional=new Set(models.map(path=>new URL(path,scope).pathname))
const registry=prefix+'clients',stateURL=new URL('./.echo-clients',scope).href
const legacy=['1.0.1-import.1','1.0.1-media.1','1.0.1','1.0.2'].map(version=>prefix+version)

self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(ui)
 for(let i=0;i<core.length;i+=6){
  await cache.addAll(core.slice(i,i+6).map(path=>new Request(path,{cache:'reload'})))
 }
 await cache.put('./',await cache.match('./index.html'))
 // Only switch when every required file has been cached. Existing documents
 // keep their JS and lazy imports; the worker never navigates a window.
 await self.skipWaiting()
})()))

// Store only opaque browser client IDs and cache names. The worker can be
// stopped and restarted while a long recording or an import is in progress.
let activeState
async function readState(){
 const response=await (await caches.open(registry)).match(stateURL)
 return response?response.json():{pins:{}}
}
async function activate(){
 const keys=(await caches.keys()).filter(key=>key.startsWith(prefix))
 const previous=await readState()
 // Old releases didn't store their active revision. A failed partial install
 // does not have the root entry, which is written last in the install handler.
 if(!previous.ui){
  for(const key of [...keys].reverse()){
   if(key===ui||(!legacy.includes(key)&&!key.startsWith(prefix+'1.0.2-')))continue
   if(await (await caches.open(key)).match('./')){previous.ui=key;break}
  }
 }
 const pins={},keep=new Set([ui,weights,registry])
 const tabs=await self.clients.matchAll({type:'all',includeUncontrolled:true})
 for(const tab of tabs){
  if(!tab.url.startsWith(scope)||tab.url.split('?')[0]===scope+'update.html')continue
  const version=previous.pins[tab.id]||previous.ui
  if(version&&version!==ui&&keys.includes(version)){
   pins[tab.id]=version
   keep.add(version)
  }
 }
 const state={ui,pins}
 await (await caches.open(registry)).put(stateURL,new Response(JSON.stringify(state)))
 activeState=Promise.resolve(state)
 await self.clients.claim()
 // Earlier bundles stored identical models alongside the UI. Only migrate
 // model URLs, never old application code. Keep live tabs' bundles intact.
 const saved=await caches.open(weights)
 for(const key of keys){
  if(legacy.includes(key)){
   const old=await caches.open(key)
   for(const path of models){
    if(await saved.match(path))continue
    const response=await old.match(path)
    if(response)await saved.put(path,response).catch(()=>{})
   }
  }
  if(!keep.has(key))await caches.delete(key)
 }
}
self.addEventListener('activate',event=>event.waitUntil(activate()))

let filling
async function prepareModels(){
 const cache=await caches.open(weights)
 for(let i=0;i<models.length;i+=3){
  await Promise.allSettled(models.slice(i,i+3).map(async path=>{
   if(!await cache.match(path))await cache.add(path)
  }))
 }
}
self.addEventListener('message',event=>{
 if(event.data==='prepare-models'){
  filling??=prepareModels().finally(()=>{filling=null})
  event.waitUntil(filling)
 }
 // Older shared update links still wait for acknowledgement.
 if(event.data==='check-update'&&event.source?.url.split('?')[0]===scope+'update.html'){
  event.source.postMessage('update-ready')
 }
})

async function serve(event,path){
 const req=event.request
 let key=ui
 if(optional.has(path))key=weights
 else if(req.mode!=='navigate'&&event.clientId){
  const {pins}=await (activeState??=readState())
  key=pins[event.clientId]||ui
  if(key!==ui&&event.resultingClientId)pins[event.resultingClientId]=key
 }
 const response=await (await caches.open(key)).match(req,{ignoreSearch:true})
 return response||fetch(req)
}
self.addEventListener('fetch',event=>{
 const req=event.request
 if(req.method!=='GET'||!req.url.startsWith(scope))return
 const path=new URL(req.url).pathname
 if(path===new URL('./update.html',scope).pathname)return
 event.respondWith(serve(event,path))
})
