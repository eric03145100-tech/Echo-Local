const assets=["./academic.json", "./academics.js", "./accounts.mjs", "./adapt.js", "./app.js", "./appearance.css", "./appearance.js", "./assistant.js", "./chat.js", "./chi_tra.traineddata", "./classifier.bin", "./cn2t.js", "./codec/LICENSE.txt", "./codec/README.txt", "./codec/decoder.mjs", "./codec/decoder.wasm", "./commons.js", "./connections.js", "./deadlines.mjs", "./decode-media.mjs", "./decode-worker.mjs", "./design.txt", "./diagram.js", "./direct.js", "./e5/config.json", "./e5/onnx/e5-0", "./e5/onnx/e5-1", "./e5/onnx/e5-2", "./e5/onnx/e5-3", "./e5/onnx/e5-4", "./e5/onnx/e5-5", "./e5/special_tokens_map.json", "./e5/tokenizer.json", "./e5/tokenizer_config.json", "./echo-compat.wasm", "./echo-llm.wasm", "./eng.traineddata", "./engine-notices.txt", "./gain.mjs", "./guide.js", "./home.js", "./icon-192.png", "./icon-512.png", "./import-audio.mjs", "./imports.mjs", "./index.html", "./industry.json", "./install.js", "./labels.json", "./languages.mjs", "./layout.js", "./learn.js", "./lesson-adapter.mjs", "./lesson.js", "./lite.html", "./local-qwen.js", "./manifest.webmanifest", "./media-formats.mjs", "./minisearch.js", "./model-cache.mjs", "./model-run.js", "./models.js", "./ms-license.txt", "./network.js", "./notes-core.mjs", "./notes-panel.css", "./notes-panel.mjs", "./notices.txt", "./open-models.mjs", "./ort-wasm-simd-threaded.jsep.mjs", "./ort-wasm-simd-threaded.jsep.wasm", "./pdf-compat.mjs", "./pdf-load.mjs", "./pdf.min.mjs", "./pdf.worker.min.mjs", "./personal.js", "./publish.js", "./qa-worker.js", "./review.js", "./router.mjs", "./safety.js", "./sha256.js", "./sources.html", "./sources.json", "./speaker.js", "./speech.js", "./storage.js", "./studio.css", "./study-q08.gguf", "./study-q2.gguf", "./study-q4.gguf", "./study-r1.gguf", "./sync-model.mjs", "./sync-panel.mjs", "./sync-register.mjs", "./sync-transport.mjs", "./tags.mjs", "./taigi.js", "./terms.json", "./tesseract-core-lstm.wasm.js", "./tesseract.min.js", "./transformers.min.js", "./turbo.js", "./vendor.js", "./video.mjs", "./voice.js", "./wav.mjs", "./whisper-fit.js", "./whisper/config.json", "./whisper/generation_config.json", "./whisper/onnx/decoder00", "./whisper/onnx/decoder01", "./whisper/onnx/encoder_model_quantized.onnx", "./whisper/preprocessor_config.json", "./whisper/tokenizer.json", "./whisper/tokenizer_config.json", "./wllama.js", "./worker.min.js", "./ws/README.md", "./ws/config.json", "./ws/onnx/model_quantized.onnx", "./ws/preprocessor_config.json"]
const prefix='echo-local-'+self.registration.scope+'-',v=prefix+'1.0.2'
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const c=await caches.open(v)
 // Revalidate the UI on upgrades even if HTTP cache entries are still fresh.
 // Preserve the default cache policy for models and keep active recordings on their current version.
 const request=path=>path==='./codec/decoder.wasm'||/\.(?:html|m?js|css|webmanifest)$/.test(path)
  ? new Request(path,{cache:'no-cache'}) : path
 for(let i=0;i<assets.length;i+=4)await c.addAll(assets.slice(i,i+4).map(request))
 await c.put('./',await c.match('./index.html'))
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith(prefix)&&k!==v)await caches.delete(k)
 await clients.claim()
})()))
self.addEventListener('fetch',e=>{
 if(e.request.method==='GET'&&e.request.url.startsWith(self.registration.scope))e.respondWith(caches.open(v).then(async c=>await c.match(e.request,{ignoreSearch:true})||fetch(e.request)))
})
