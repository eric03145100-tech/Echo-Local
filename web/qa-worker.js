import {affinity} from './adapt.js'
import {env,pipeline} from './transformers.min.js'
env.backends.onnx.wasm.wasmPaths=new URL('./',location.href).href
env.backends.onnx.wasm.numThreads=1
env.backends.onnx.wasm.proxy=false
env.allowLocalModels=true;env.allowRemoteModels=false;env.localModelPath=new URL('./',location.href).pathname
let model
const raw=self.fetch.bind(self)
self.fetch=async (url,options)=>{
 const name=typeof url==='string'?url:url.url||String(url)
 if(name.endsWith('/e5/onnx/model_quantized.onnx')){
  const chunks=[]
  for(let i=0;i<6;i++){
   const resp=await raw(name.replace('model_quantized.onnx','e5-'+i),options)
   if(!resp.ok)throw Error('模型分段未取得')
   chunks.push(await resp.blob());postMessage({progress:Math.round(100*(i+1)/6)})
  }
  return new Response(new Blob(chunks),{headers:{'content-type':'application/octet-stream'}})
 }
 return raw(url,options)
}
onmessage=async({data:{query,sources,task,weights}})=>{
 try{
 model??=await pipeline('feature-extraction','e5',{dtype:'q8',device:'wasm'})
 const encode=async t=>(await model(t,{pooling:'mean',normalize:true})).data
 let q=await encode('query: '+(query||task).slice(0,160))
 const lines=sources.split('\n').filter(l=>l.includes(' ｜ ')).slice(0,12)
 let best=-1,answer='不清楚'
 for(const l of lines){
  let vec=await encode('passage: '+l.split('　').slice(1).join(' ').slice(0,310))
  let score=vec.reduce((n,x,i)=>n+x*q[i],0)
  if(score>.72){const adjusted=score+.025*affinity(l,weights);if(adjusted>best){best=adjusted;answer=l}}
 }
 postMessage({answer})
 }catch(e){postMessage({error:e.message||'無法載入模型'})}
}
