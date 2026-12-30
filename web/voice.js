import {pipeline,env} from './transformers.min.js'
env.allowLocalModels=true
env.allowRemoteModels=false
env.localModelPath=new URL('./',location.href).pathname
env.backends.onnx.wasm.wasmPaths=new URL('./',location.href).href
env.backends.onnx.wasm.numThreads=1
env.backends.onnx.wasm.proxy=false
const original=self.fetch.bind(self)
self.fetch=async (r,opt)=>{
 let u=typeof r==='string'?r:r.url||String(r)
 if(u.endsWith('/decoder_model_merged_quantized.onnx')){
  let parts=await Promise.all(['00','01'].map(async s=>{
   let p=await original(u.replace('decoder_model_merged_quantized.onnx','decoder'+s),opt)
   if(!p.ok)throw Error('語音權重無法讀取')
   return p.blob()
  }))
  return new Response(new Blob(parts))
 }
 return original(r,opt)
}
let model
self.onmessage=async e=>{
 const {pcm,lang}=e.data
 try{
  if(!model)model=await pipeline('automatic-speech-recognition','whisper',{dtype:'q8',device:'wasm'})
  if(!pcm)return postMessage({ready:true})
  let a=await model(pcm,{task:'transcribe',...(lang?{language:lang}:{}),max_new_tokens:220})
  postMessage({text:a.text.trim()})
 }catch(e){console.error(e.message);postMessage({error:e.message})}
}
