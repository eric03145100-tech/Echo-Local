import {listen,phrases,normalized,speechPresent} from './languages.mjs'
import {pipeline,env,Tensor} from './transformers.min.js'
import {decoder,fitWhisper,repeated} from './whisper-fit.js'
env.allowLocalModels=true
env.allowRemoteModels=false
env.useBrowserCache=false
env.localModelPath=new URL('./',location.href).pathname
env.backends.onnx.wasm.wasmPaths=new URL('./',location.href).href
env.backends.onnx.wasm.numThreads=1
env.backends.onnx.wasm.proxy=false
const original=self.fetch.bind(self)
let model,weights,projection,training=false,patched=false
self.fetch=async (r,opt)=>{
 const u=typeof r==='string'?r:r.url||String(r)
 if(u.endsWith('/encoder_model_quantized.onnx')){
  const r=await original(u,opt)
  if(!r.ok)return r
  const b=await r.arrayBuffer()
  // Remove four unused encoder attention outputs (216 MB per run). No tensor weights change.
  // The guard ties the small protobuf edit to the exact ONNX file packaged with this version.
  if(b.byteLength===10124910&&crypto.subtle){
   const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('')
   if(digest==='fd9d995b9dcb0520f0dbf6cf68651af639fc385f594d9d876e69ca2802dc438e'){
    new Uint8Array(b).set([188,250],25)
    return new Response(new Blob([new Uint8Array(b,0,10098413),new Uint8Array(b,10098653)]))
   }
  }
  return new Response(b)
 }
 if(!u.endsWith('/decoder_model_merged_quantized.onnx'))return original(r,opt)
 const parts=await Promise.all(['00','01'].map(async s=>{
  const p=await original(u.replace('decoder_model_merged_quantized.onnx','decoder'+s),opt)
  if(!p.ok)throw Error('語音權重無法讀取')
  return p.blob()
 }))
 const base=new Blob(parts)
 if(!weights&&!training)return new Response(base)
 const result=await decoder(await base.arrayBuffer(),weights,training)
 projection=result.projection;patched=true
 return new Response(result.body)
}
self.onmessage=async e=>{
 const {pcm,lang,mode}=e.data
 try{
  if(lang==='nan'){
   if(!e.data.allowTai)throw Error('請在音檔頁確認台語助手的使用權限。')
   const {transcribeTaigi}=await import('./taigi.js')
   const text=await transcribeTaigi(pcm)
   return postMessage(pcm?{text:repeated(text)?'':text,languages:['nan']}:{ready:true})
  }
  if(e.data.turbo){
   const {transcribeTurbo}=await import('./turbo.js')
   if(!pcm){await transcribeTurbo(null,'');return postMessage({ready:true})}
   const texts=[]
   for(const part of lang==='mix'?phrases(pcm):[pcm]){
    if(!speechPresent(part))continue
    const text=await transcribeTurbo(normalized(part),lang==='mix'?'':lang)
    if(text&&!repeated(text))texts.push(text)
   }
   const text=texts.join(' ')
   const codes=lang&&lang!=='mix'?[lang]:/[一-鿿]/u.test(text)&&!/[ぁ-ヿ가-힣]/u.test(text)?['zh']:[]
   return postMessage({text,languages:codes})
  }
  if(!model){
   weights=e.data.weights
   training=mode==='fit'
   model=await pipeline('automatic-speech-recognition','whisper',{dtype:'q8',device:'wasm'})
   if((weights||training)&&!patched)throw Error('未載入預期的語音模型')
  }
  if(mode==='fit'||mode==='evaluate')return postMessage(await fitWhisper(model,Tensor,projection,e.data))
  if(!pcm)return postMessage({ready:true,patched})
  postMessage({...await listen(model,Tensor,pcm,lang,repeated,mode==='check',!!weights),patched})
 }catch(e){postMessage({error:e.message||String(e)})}
}
