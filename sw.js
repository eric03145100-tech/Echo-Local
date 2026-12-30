const core=["./academic.json", "./academics.js", "./accounts.mjs", "./adapt.js", "./app.js", "./appearance.css", "./appearance.js", "./assistant.js", "./chat.js", "./cn2t.js", "./codec/LICENSE.txt", "./codec/README.txt", "./codec/decoder.mjs", "./codec/decoder.wasm", "./commons.js", "./connections.js", "./deadlines.mjs", "./decode-media.mjs", "./decode-worker.mjs", "./design.txt", "./diagram.js", "./direct.js", "./engine-notices.txt", "./gain.mjs", "./guide.js", "./home.js", "./icon-192.png", "./icon-512.png", "./import-audio.mjs", "./imports.mjs", "./index.html", "./industry.json", "./install.js", "./labels.json", "./languages.mjs", "./layout.js", "./learn.js", "./lesson-adapter.mjs", "./lesson.js", "./lite.html", "./local-qwen.js", "./manifest.webmanifest", "./media-formats.mjs", "./minisearch.js", "./model-cache.mjs", "./model-run.js", "./models.js", "./ms-license.txt", "./network.js", "./notes-core.mjs", "./notes-panel.css", "./notes-panel.mjs", "./notices.txt", "./open-models.mjs", "./ort-wasm-simd-threaded.jsep.mjs", "./pdf-compat.mjs", "./pdf-load.mjs", "./pdf.min.mjs", "./pdf.worker.min.mjs", "./personal.js", "./publish.js", "./qa-worker.js", "./review.js", "./router.mjs", "./safety.js", "./sha256.js", "./sources.html", "./sources.json", "./speaker.js", "./speech.js", "./storage.js", "./studio.css", "./sync-model.mjs", "./sync-panel.mjs", "./sync-register.mjs", "./sync-transport.mjs", "./tags.mjs", "./taigi.js", "./terms.json", "./tesseract.min.js", "./transformers.min.js", "./turbo.js", "./vendor.js", "./video.mjs", "./voice.js", "./wav.mjs", "./whisper-fit.js", "./wllama.js", "./worker.min.js"]
const models=["./chi_tra.traineddata", "./classifier.bin", "./e5/config.json", "./e5/onnx/e5-0", "./e5/onnx/e5-1", "./e5/onnx/e5-2", "./e5/onnx/e5-3", "./e5/onnx/e5-4", "./e5/onnx/e5-5", "./e5/special_tokens_map.json", "./e5/tokenizer.json", "./e5/tokenizer_config.json", "./echo-compat.wasm", "./echo-llm.wasm", "./eng.traineddata", "./ort-wasm-simd-threaded.jsep.wasm", "./study-q08.gguf", "./study-q2.gguf", "./study-q4.gguf", "./study-r1.gguf", "./tesseract-core-lstm.wasm.js", "./whisper/config.json", "./whisper/generation_config.json", "./whisper/onnx/decoder00", "./whisper/onnx/decoder01", "./whisper/onnx/encoder_model_quantized.onnx", "./whisper/preprocessor_config.json", "./whisper/tokenizer.json", "./whisper/tokenizer_config.json", "./ws/README.md", "./ws/config.json", "./ws/onnx/model_quantized.onnx", "./ws/preprocessor_config.json"]
const uiRevision='67031861060afe70',modelRevision='071a63a871ad0851'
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
