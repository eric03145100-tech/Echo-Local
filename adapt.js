// Small local residual language model. Sparse logistic SGD for character transitions.
// No raw examples are retained in the training store. Refit on edits to remove stale labels.
function hash(text){
 let v=2166136261
 for(let i=0;i<text.length;i++)v=Math.imul(v^text.charCodeAt(i),16777619)
 return v>>>0
}
const norm=t=>t.toLowerCase().replace(/[^一-龥a-z0-9]+/g,' ')
function visit(text,step){
 for(const token of norm(text).split(' ')){
  for(let i=1;i<token.length;i++){
   step(hash(token.slice(i-1,i+1)))
   if(i>1)step(hash(token.slice(i-2,i+1)))
  }
 }
}
export function fit(doc){
 const weights=new Map()
 let count=0,steps=0
 if(doc.trash)return null
 const update=(text,y)=>visit(text,k=>{
  if(steps>=12000)return
  const w=weights.get(k)||0
  weights.set(k,w+0.7*(y-1/(1+Math.exp(-w))))
  steps++
 })
 for(let i=doc.events.length-1;i>=0&&steps<10000;i--){
  const e=doc.events[i]
  if(!e.text||e.speakerAuto||e.kind==='AI 草稿'||e.unknown||/^(此刻已標記，請回聽原音。|請回聽這個時間點。)$/.test(e.text))continue
  const corrected=e.original!=null&&e.original!==e.text
  if(!corrected&&!['手記','重點'].includes(e.kind)&&!e.star)continue
  const before=steps
  if(corrected)update(e.original.slice(0,450),0)
  update(e.text.slice(0,450),1)
  if(steps>before)count++
 }
 if(!steps)return null
 const w=Array.from(weights)
 const field=doc.course||doc.campus?JSON.stringify([doc.field,doc.campus||'',doc.course||'']):doc.field
 return {field,count,steps,w,signature:hash(JSON.stringify([field,count,steps,w]))}
}
export function combine(records,field){
 const w=new Map()
 for(const row of records)if(row.field===field)for(const [i,x] of row.w)w.set(i,Math.max(-2,Math.min(2,(w.get(i)||0)+x)))
 return w
}
export function affinity(text,w){
 if(!w?.size)return 0
 let sum=0,n=0
 visit(text.slice(0,400),i=>{sum+=w.get(i)||0;n++})
 return Math.tanh(sum/Math.sqrt(n||1))
}
// Bias only continuations also found in this request. Never add words from unrelated notes.
export function biasTokens(tokenizer,prompt,w){
 const pairs=new Map()
 const ids=tokenizer.encode(prompt,{add_special_tokens:false})
 for(let i=1;i<ids.length;i++){
  const a=ids[i-1],b=ids[i]
  const phrase=tokenizer.decode([a,b],{skip_special_tokens:true})
  const delta=.55*affinity(phrase,w)
  if(!delta)continue
  if(!pairs.has(a))pairs.set(a,new Map())
  pairs.get(a).set(b,delta)
 }
 return (input,scores)=>{
  const candidates=pairs.get(Number(input[0].at(-1)))
  if(candidates)for(const [id,delta] of candidates)scores.data[id]+=delta
  return scores
 }
}
export function unsupportedNumbers(answer,source){
 const tokens=s=>s.match(/\d+(?:\.\d+)?|[零〇一二三四五六七八九十百千萬億兩]+(?:[點点][零〇一二三四五六七八九]+)?/g)||[]
 const found=new Set(tokens(source))
 return tokens(answer).filter(n=>(/\d/.test(n)||n.length>1)&&!found.has(n))
}
