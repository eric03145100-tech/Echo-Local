import {WeSpeakerFeatureExtractor,WeSpeakerResNetModel,env} from './transformers.min.js'
env.allowLocalModels=true;env.allowRemoteModels=false;env.localModelPath=new URL('./',location.href).pathname
env.backends.onnx.wasm.wasmPaths=new URL('./',location.href).href
env.backends.onnx.wasm.numThreads=1;env.backends.onnx.wasm.proxy=false
const dot=(a,b)=>a.reduce((sum,x,i)=>sum+x*b[i],0)
function unit(a){let n=Math.sqrt(dot(a,a));return a.map(x=>x/n)}
onmessage=async({data:{pcm,limit}})=>{
 try{
 let extractor=await WeSpeakerFeatureExtractor.from_pretrained('ws')
 let model=await WeSpeakerResNetModel.from_pretrained('ws',{dtype:'q8',device:'wasm'})
 let parts=[],groups=[]
 for(let i=0;i+12800<=pcm.length;i+=40000){
 let block=pcm.slice(i,i+40000)
 if(dot(block,block)/block.length<0.000004)continue
 let crossings=0
 for(let j=1;j<block.length;j++)if(block[j]*block[j-1]<0)crossings++
 if(crossings<5||crossings/block.length>.4)continue
 let v=unit(Array.from((await model(await extractor(block))).last_hidden_state.data))
 if(!v.every(Number.isFinite))continue
 parts.push({t:i/16000,end:(i+block.length)/16000,v})
 postMessage({progress:Math.round(100*(i+block.length)/pcm.length)})
 }
 if(!parts.length)throw Error('不清楚，沒有足夠清晰的人聲')
 groups=[parts[0].v]
 while(groups.length<(limit||8)){
 let best=1,candidate
 for(let p of parts){let near=Math.max(...groups.map(g=>dot(g,p.v)));if(near<best){best=near;candidate=p.v}}
 if(!candidate||best>(limit?.97:.45))break
 groups.push(candidate)
 }
 for(let it=0;it<8;it++){
 let sums=groups.map(g=>g.map(()=>0))
 for(let p of parts){let scores=groups.map(g=>dot(g,p.v));p.who=scores.indexOf(Math.max(...scores));p.v.forEach((x,i)=>sums[p.who][i]+=x)}
 groups=sums.map((v,i)=>dot(v,v)>0?unit(v):groups[i])
 }
 let turns=[]
 for(let {t,end,who} of parts){
 let last=turns.at(-1)
 if(last&&last.who===who&&last.end===t)last.end=end
 else turns.push({t,end,who})
 }
 postMessage({turns,groups})
 }catch(e){postMessage({error:e.message})}
}
