export const format={"sha":"6c0c125986b007d2e3734bec84c18bda0152071b90b87fadac6d7764499927a0","scale":0.002265241928398609,"zero":127,"positions":[1361228,1362815,1364546],"addOutput":[[25,190,"o77TDgq0AQoVZW5jb2Rlcl9oaWRkZW5fc3RhdGVzEh9lbmNvZGVyX2hpZGRlbl9zdGF0ZXNfcXVhbnRpemVkEhtlbmNvZGVyX2hpZGRlbl9zdGF0ZXNfc2NhbGUSIGVuY29kZXJfaGlkZGVuX3N0YXRlc196ZXJvX3BvaW50GiRlbmNvZGVyX2hpZGRlbl9zdGF0ZXNfUXVhbnRpemVMaW5lYXIiFUR5bmFtaWNRdWFudGl6ZUxpbmVhcgqYvA=="],[794,36,"Egp0cmFpbl9ub3JtGgtvcHRpbXVtOjppZiICSWYqi8kSCgtlbHNlX2JyYW5jaDL3"],[240797,0,"Yl4KJi9tb2RlbC9kZWNvZGVyL2xheWVyX25vcm0vRGl2X291dHB1dF8wEjQKMggBEi4KDBIKYmF0Y2hfc2l6ZQoZEhdkZWNvZGVyX3NlcXVlbmNlX2xlbmd0aAoDCIAD"],[304987,19,"pu4PCgt0aGVuX2JyYW5jaDKS7g=="],[510413,0,"Yl4KJi9tb2RlbC9kZWNvZGVyL2xheWVyX25vcm0vRGl2X291dHB1dF8wEjQKMggBEi4KDBIKYmF0Y2hfc2l6ZQoZEhdkZWNvZGVyX3NlcXVlbmNlX2xlbmd0aAoDCIAD"],[30727728,0,"YkIKCnRyYWluX25vcm0SNAoyCAESLgoMEgpiYXRjaF9zaXplChkSF2RlY29kZXJfc2VxdWVuY2VfbGVuZ3RoCgMIgAM="]],"bytes":30727765}
// Only the final decoder layer normalization of the bundled Whisper Tiny is trainable.
// The model's tokenizer and tied, quantized projection stay frozen.
const width=384, vocab=51865
export function validDelta(a){
 return a instanceof Float32Array && a.length===2*width && a.every(x=>Number.isFinite(x)&&Math.abs(x)<=0.5)
}
export async function decoder(bytes,weights,training){
 if(bytes.byteLength!==format.bytes)throw Error('語音模型大小不符')
 const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))
 const sha=Array.from(digest,x=>x.toString(16).padStart(2,'0')).join('')
 if(sha!==format.sha)throw Error('語音模型版本不符')
 if(weights){
  if(!validDelta(weights))throw Error('本機模型參數無效')
  const view=new DataView(bytes)
  for(let i=0;i<weights.length;i++){
   const pos=format.positions[Number(i>=width)]+4*(i%width)
   view.setFloat32(pos,view.getFloat32(pos,true)+weights[i],true)
  }
 }
 if(!training)return {body:bytes}
 // Additional training-only ONNX output: the pre-affine activations, both If branches.
 // The offsets and bytes are valid only for the verified graph above.
 const parts=[]
 let start=0
 for(const [at,n,extra] of format.addOutput){
  parts.push(new Uint8Array(bytes,start,at-start),Uint8Array.from(atob(extra),s=>s.charCodeAt(0)))
  start=at+n
 }
 parts.push(new Uint8Array(bytes,start))
 return {body:new Blob(parts),projection:new Uint8Array(bytes,format.positions[2],vocab*width)}
}
const tokenFor={en:50259,zh:50260,ko:50264,ja:50266}
export function language(lang,text){
 if(lang)return tokenFor[lang]?lang:null
 if(/[ぁ-ヿ]/.test(text))return 'ja'
 if(/[가-힣]/.test(text))return 'ko'
 if(/[一-鿿]/.test(text))return 'zh'
 return /^[\x00-\x7f]+$/.test(text)?'en':null
}
export function sampleOK(pcm,text){
 if(!(pcm instanceof Float32Array)||pcm.length<8000||pcm.length>208000||typeof text!=='string'||!text.trim()||text.length>160||/<\||\|>|無法辨識或無語音/.test(text))return false
 let sum=0
 for(const v of pcm)sum+=v*v
 return Number.isFinite(sum)&&sum/pcm.length>1e-7
}
// Teacher forcing. Suppress special tokens in the targets. Full-vocabulary cross entropy,
// with probabilities below 1e-6 omitted only from the derivative to limit mobile CPU use.
export function measure(scores,truth,activation,projection,grad){
 const residual=new Float64Array(width)
 let total=0,miss=0
 for(let t=0;t<truth.length;t++){
  const base=(t+3)*vocab,target=truth[t]
  let best=0,max=-Infinity,z=0
  for(let c=0;c<vocab;c++)if(scores[base+c]>max){max=scores[base+c];best=c}
  for(let c=0;c<vocab;c++)z+=Math.exp(scores[base+c]-max)
  total+=Math.log(z)+max-scores[base+target]
  miss+=Number(best!==target)
  if(!grad)continue
  residual.fill(0)
  for(let c=0;c<vocab;c++){
   const p=Math.exp(scores[base+c]-max)/z-Number(c===target)
   if(Math.abs(p)<1e-6)continue
   const offset=c*width
   for(let i=0;i<width;i++)residual[i]+=p*(projection[offset+i]-format.zero)
  }
  for(let i=0;i<width;i++){
   const g=residual[i]*format.scale/truth.length
   grad[i]+=g*activation[(t+3)*width+i]
   grad[width+i]+=g
  }
 }
 if(!Number.isFinite(total))throw Error('無法計算辨識誤差')
 return {loss:total/truth.length,miss,n:truth.length}
}
export function step(weights,grad){
 let norm=Math.hypot(...grad)
 if(!Number.isFinite(norm)||norm<1e-9)throw Error('訓練梯度無效')
 const out=Float32Array.from(grad,(v,i)=>Math.min(.48,Math.max(-.48,(weights?.[i]||0)*.98-1.4*v/norm)))
 if(!validDelta(out))throw Error('訓練參數超出範圍')
 return out
}
export function improved(before,after){
 return before.n>0&&before.n===after.n&&after.miss<=before.miss&&Number.isFinite(after.loss)&&after.loss>=0&&after.loss+1e-5<before.loss
}
export async function fitWhisper(model,Tensor,projection,{mode,samples,weights}){
 async function score({pcm,text,lang},grad){
  if(!sampleOK(pcm,text))throw Error('音訊太短、靜音或標註不適用')
  const lid=tokenFor[language(lang,text)]
  if(!lid)throw Error('這個語言暫不支援訓練')
  const truth=model.tokenizer.encode((lid===50259?' ':'')+text.trim(),{add_special_tokens:false})
  if(!truth.length||truth.length>96||truth.some(t=>t<0||t>=50257))throw Error('校正稿長度或格式不適用')
  const prefix=[50258,lid,50359,50363,...truth.slice(0,-1)]
  const decoder_input_ids=new Tensor('int64',BigInt64Array.from(prefix,BigInt),[1,prefix.length])
  const {input_features}=await model.processor(pcm)
  const outputs=await model.model.forward({input_features,decoder_input_ids})
  try{
   if(outputs.logits?.data?.length!==vocab*prefix.length||grad&&outputs.train_norm?.data?.length!==width*prefix.length)throw Error('訓練用輸出不完整')
   return measure(outputs.logits.data,truth,outputs.train_norm?.data,projection,grad)
  }finally{
   for(const t of Object.values(outputs))t?.dispose?.()
   decoder_input_ids.dispose?.();input_features.dispose?.()
  }
 }
 const baseline=await score(samples[0])
 if(mode==='evaluate')return {baseline}
 if(!projection||samples.length<3||samples.length>7)throw Error('校正樣本數量不符')
 const grad=new Float64Array(2*width)
 for(const sample of samples.slice(1))await score(sample,grad)
 return {baseline,candidate:step(weights,grad),trained:samples.length-1}
}

// Compare actual free-running transcripts. Training loss alone misses decoding loops.
const letters=t=>String(t||'').normalize('NFKC').toLowerCase().replace(/[\p{P}\p{Z}\s]/gu,'')
export function repeated(t){
 const s=letters(t)
 return /(.)\1{6,}|(.{2,16}?)\2{4,}/u.test(s)
}
export function charErrors(reference,output){
 const a=Array.from(letters(reference)),b=Array.from(letters(output))
 let row=Array.from({length:b.length+1},(_,j)=>j)
 for(let i=0;i<a.length;i++){
  const next=[i+1]
  for(let j=0;j<b.length;j++)next.push(Math.min(row[j]+Number(a[i]!==b[j]),row[j+1]+1,next[j]+1))
  row=next
 }
 return {errors:row[b.length],length:a.length}
}
export function safeTranscript(truth,before,after){
 if(!letters(after)||repeated(after))return false
 const a=charErrors(truth,before),b=charErrors(truth,after)
 return b.length>0&&b.errors<=a.errors&&b.errors<=.2*b.length
}
