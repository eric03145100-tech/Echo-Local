import {biasTokens,unsupportedNumbers} from './adapt.js'
import {env,pipeline} from './transformers.min.js'
env.allowLocalModels=false
env.backends.onnx.wasm.wasmPaths=new URL('./',location.href).href
env.backends.onnx.wasm.numThreads=1
env.backends.onnx.wasm.proxy=false
onmessage=async({data})=>{
 try{
  let progress=-1
  const generate=await pipeline('text-generation','onnx-community/Qwen2.5-0.5B-Instruct',{dtype:'q8',device:'wasm',progress_callback:e=>{
   if(e.status==='progress'&&e.file.endsWith('.onnx')&&Math.round(e.progress)!==progress){progress=Math.round(e.progress);postMessage({status:'載入 Qwen '+Math.round(e.progress)+'%'})}
  }})
  const run=async(text,n,w)=>{
   const messages=[{role:'system',content:data.general?'你是 Echo 助理。用繁體中文回答，不知道就回答不清楚。':'根據摘錄用繁體中文回答，無證據回答不清楚。'},{role:'user',content:text}]
   const opts={max_new_tokens:n,do_sample:false}
   if(w?.size)opts.logits_processor=[biasTokens(generate.tokenizer,text,w)]
   const [r]=await generate(messages,opts)
   return r.generated_text.at(-1).content.trim()
  }
  postMessage({status:'正在測試短句…'})
  if(!await run('回答數字 1',6))throw Error()
  postMessage({status:'本機試跑完成，正在生成…'})
  const answer=await run(data.prompt,160,data.weights)
  if(unsupportedNumbers(answer,data.prompt).length)return postMessage({warning:'Qwen 產生了原文未見的數字，改列原文供核對。'})
  postMessage({answer})
 }catch{postMessage({error:true})}
}
