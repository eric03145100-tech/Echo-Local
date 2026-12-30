// cache.py prepends the file lists and hashes. Keep models separate so a
// missing speech model never prevents an M4A decoder update.
const scope=self.registration.scope,prefix='echo-local-'+scope+'-'
const ui=prefix+'1.0.2-'+uiRevision,weights=prefix+'models-'+modelRevision
const optional=new Set(models.map(path=>new URL(path,scope).pathname))
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(ui)
 for(let i=0;i<core.length;i+=6){
  await cache.addAll(core.slice(i,i+6).map(path=>new Request(path,{cache:'reload'})))
 }
 await cache.put('./',await cache.match('./index.html'))
})()))

self.addEventListener('activate',event=>event.waitUntil((async()=>{
 const saved=await caches.open(weights)
 for(const key of await caches.keys()){
  if(!key.startsWith(prefix)||key===ui||key===weights)continue
  // The original 1.0.1 and 1.0.2 caches contain these same model bytes.
  // Copy only model URLs, never old app code or decoders.
  if(['1.0.1-import.1','1.0.1-media.1','1.0.1','1.0.2'].includes(key.slice(prefix.length))){
   const old=await caches.open(key)
   for(const path of models){
    if(await saved.match(path))continue
    const response=await old.match(path)
    if(response)await saved.put(path,response).catch(()=>{})
   }
  }
  await caches.delete(key)
 }
 await self.clients.claim()
})()))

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
 if(event.data==='check-update'&&event.source?.url.split('?')[0]===scope+'update.html'){
  event.waitUntil((async()=>{
   const tabs=await self.clients.matchAll({type:'window',includeUncontrolled:true})
   const other=tabs.some(c=>c.url.startsWith(scope)&&!c.url.startsWith(scope+'update.html'))
   if(!other)await self.skipWaiting()
   event.source.postMessage(other?'close-other-tabs':'update-ready')
  })())
 }
})
self.addEventListener('fetch',event=>{
 const req=event.request
 if(req.method!=='GET'||!req.url.startsWith(scope))return
 const path=new URL(req.url).pathname
 if(path===new URL('./update.html',scope).pathname)return
 const key=optional.has(path)?weights:ui
 event.respondWith(caches.open(key).then(async cache=>await cache.match(req,{ignoreSearch:true})||fetch(req)))
})
