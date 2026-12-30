// The client never supplies endpoint URLs. Only a live public listing can enable a route.
export const vendors={nvidia:'NVIDIA NIM',zen:'OpenCode',router:'OpenRouter',google:'Google',groq:'Groq'}
export const manual=[
 ['groq','openai/gpt-oss-120b','GPT-OSS 120B'],
 ['google','gemini-3.1-flash-lite','Gemini 3.1 Flash-Lite'],
 ['groq','qwen/qwen3.8-27b','Qwen 3.8 27B'],
 ['groq','openai/gpt-oss-20b','GPT-OSS 20B']
].map(([vendor,id,name])=>({vendor,id,name,manual:true}))
const zero=x=>x===0||typeof x==='string'&&/^0(?:\.0+)?$/.test(x)
function freeCost(x){
 return typeof x==='object'&&x!==null&&!Array.isArray(x)?Object.values(x).every(freeCost):zero(x)
}
export function discover(vendor,data){
 const out=[]
 if(!Array.isArray(data))return out
 for(const row of data){
  const id=row?.id
  if(typeof id!=='string'||id.length>110||!(/^[a-z0-9._:/-]+$/i.test(id)))continue
  let family=''
  if(vendor==='router'){
   if(!zero(row.pricing?.prompt)||!zero(row.pricing?.completion)||!freeCost(row.pricing))continue
   if(id!=='openrouter/free'&&!/^(qwen\/qwen4|deepseek\/deepseek|google\/gemma|z-ai\/glm|nvidia\/nemotron|openai\/gpt-oss)[a-z0-9._-]*:free$/.test(id))continue
  }else if(vendor==='zen'){
   const c=row.cost?.text
   if(!/^(deepseek-|qwen4|nemotron-|mimo-)[a-z0-9._-]+-free$/.test(id)||row.type!=='chat'||row.recommended_api!=='chat-completions'||!zero(c?.input?.price)||!zero(c?.output?.price)||!freeCost(row.cost))continue
  }else if(vendor==='nvidia'){
   // NIM developer prototype catalog does not publish account balances.
   if(id!=='qwen/qwen4-35b-a3b'||row.owned_by!=='qwen'||row.paid||row.price!=null||'cost' in row||'pricing' in row)continue
  }else continue
  if(id.includes('qwen4'))family='Qwen4'
  if(id.includes('deepseek'))family='DeepSeek'
  const name=id==='openrouter/free'?'免費自選':id.split('/').pop().replace(/(:free|-free)$/,'').replace(/^qwen4/,'Qwen4').replace(/^deepseek/,'DeepSeek').replace(/^gemma/,'Gemma').replace(/^nemotron/,'Nemotron')
  if(!out.some(x=>x.id===id))out.push({vendor,id,name,family})
 }
 return out
}
export const priority=['Qwen4','DeepSeek']
export function plan({mode,keys,first,task,stats={},offline=false,models=[],preferred='',blocked=new Map()}){
 if(offline||!['cloud','auto'].includes(mode))return []
 const available=models.filter(m=>keys[m.vendor]&&!(blocked.get(m.id)>Date.now()||blocked.get(m.vendor)>Date.now()))
 if(mode==='cloud')return available.filter(m=>m.id===first)
 const order=preferred?[preferred,...priority.filter(f=>f!==preferred)]:task==='問答'?priority:[...priority].reverse()
 function score(m){
  const [yes,no]=stats[task+m.id]||[0,0]
  return (m.family?4-order.indexOf(m.family):0)+(1+yes)/(2+yes+no)+(m.id==='openrouter/free'?-1:0)
 }
 const list=available.filter(m=>!m.manual).sort((a,b)=>score(b)-score(a))
 const picked=[],seen=new Set()
 for(const m of list){
  const k=m.family||m.vendor
  if(!seen.has(k)){picked.push(m);seen.add(k)}
 }
 return [...picked,...list.filter(m=>!picked.includes(m))].slice(0,6)
}
export async function runPlan(list,keys,prompt,send=fetch,blocked=new Map(),general=false){
 const log=[]
 for(const m of list){
  if(blocked.get(m.vendor)>Date.now())continue
  const label=vendors[m.vendor]+' · '+m.name
  try{
   const r=await send('/ai/free',{method:'POST',redirect:'error',cache:'no-store',
    headers:{'Content-Type':'application/json','X-Echo-Model':'free-only'},
    body:JSON.stringify({id:m.id,vendor:m.vendor,key:keys[m.vendor],prompt,general,manual:m.manual===true}),signal:AbortSignal.timeout(45000)})
   if(r.ok){
    const {answer,model}=await r.json()
    if(answer?.trim())return {answer,model:m,label:label+(model&&model!==m.id?' ('+model+')':''),log}
   }
   const reason=({401:'金鑰失效',403:'未授權',429:'額度或速率限制',402:'無免費額度',404:'無免費端點',503:'暫時無法確認'})[r.status]||'未能完成'
   log.push(label+' · '+reason)
   if(![401,403,429,402,404,502,503,504].includes(r.status))break
   const wait=Math.min(86400,Math.max(60,Number(r.headers.get('retry-after'))||60))
   const shared=[401,402,403].includes(r.status)||(r.status===429&&r.headers.get('X-Echo-Limit')==='account')
   blocked.set(shared?m.vendor:m.id,Date.now()+wait*1000)
  }catch{log.push(label+' · 連線中斷');break}
 }
 return {log}
}
