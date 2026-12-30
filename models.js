import {connectPanel,askConnected,connectedName,disconnectAll} from './connections.js'
import {networkOn,networkSession,mountNetwork,offlineMessage} from './network.js'
import {liveModels,direct} from './direct.js'
import {picker,selectedPack,remember} from './open-models.mjs'
import {manual,vendors,plan,runPlan} from './router.mjs'
const modes={local:'內建開源模型',zero:'原文與詞庫',cloud:'指定雲端',auto:'自動選擇',mine:'我的 AI 帳號'}
let pack=selectedPack()
export const usingOpen=()=>mode==='local'&&!!pack
let mode=pack?'local':'zero',first='',keys={},alive=null
export const modelBusy=()=>Boolean(alive)
const $=id=>document.getElementById(id)
const stats=()=>JSON.parse(localStorage.echoVotes||'{}')
const add=(tag,parent,text)=>{const x=document.createElement(tag);x.textContent=text;parent.append(x);return x}
function panel(title){
 const d=add('dialog',document.body,'')
 d.className='modelPanel';d.setAttribute('aria-label',title)
 const bar=add('div',d,'');bar.className='row'
 add('h2',bar,title).className='grow'
 mountNetwork(add('button',bar,''))
 add('button',bar,'關閉').onclick=()=>d.close()
 d.onclose=()=>d.remove()
 d.showModal()
 return d
}
export const useExtracts=()=>mode==='zero'
function refresh(){
 document.querySelectorAll('.aiChoose').forEach(b=>b.textContent='AI · '+(mode==='zero'?'選模型':usingOpen()?pack.name:mode==='mine'?connectedName():mode==='cloud'?chosenName:modes[mode])+' ▾')
 window.dispatchEvent(new Event('echo-model'))
 if($('engine5'))$('engine5').hidden=mode!=='zero'||$('kind10')?.value==='general'
}
export function mount(b){
 b.classList.add('aiChoose');b.onclick=()=>settings(mode==='zero'?'local':mode);refresh()
}
let models=[],preferred='',chosenName='',blocked=new Map(),allowZen=true
async function scan(){
 if(!networkOn())return []
 try{
  const r=await liveModels()
  if(!r.ok)throw Error()
  const data=await r.json()
  if(!Array.isArray(data.models)||!Array.isArray(data.failed))throw Error()
  models=data.models
  return data.failed
 }catch{models=[];return ['router','zen','nvidia']}
}
function forgetAccounts(reset=false){
  disconnectAll();keys={};first='';models=[];if(reset||!usingOpen()){mode='zero';remember(null);pack=null}
  for(const d of document.querySelectorAll('dialog.modelPanel[open]'))d.close()
  refresh()
}
window.addEventListener('echo-network',()=>{if(!networkOn())forgetAccounts()})
window.addEventListener('pagehide',()=>forgetAccounts())
export function settings(start){
 const d=panel('AI 模型')
 const select=add('select',d,'');select.ariaLabel='運作模式'
 for(const [k,v] of Object.entries(modes)){
  const option=new Option(v,k)
  option.disabled=!['zero','local'].includes(k)&&!networkOn()
  select.add(option)
 }
 const enable=()=>{for(const opt of select.options)opt.disabled=!['zero','local'].includes(opt.value)&&!networkOn();render()}
 window.addEventListener('echo-network',enable)
 d.addEventListener('close',()=>window.removeEventListener('echo-network',enable),{once:true})
 select.value=start==='local'?'local':start==='mine'&&networkOn()?'mine':mode
 const detail=add('p',d,'')
 const builtIn=add('div',d,'')
 const updatePacks=picker(builtIn,{
  current:()=>usingOpen()?pack:null,online:networkOn,
  use:m=>{pack=m;mode='local';remember(m);refresh();d.close()},
  removed:()=>{pack=null;mode='zero';remember(null);refresh()}
 })
 const mine=add('div',d,'')
 let chooseAccount
 if(start==='mine'&&!networkOn()){
  const open=()=>{if(networkOn()){select.value='mine';render()}}
  window.addEventListener('echo-network',open,{once:true})
  d.addEventListener('close',()=>window.removeEventListener('echo-network',open),{once:true})
 }
 const cloud=add('div',d,'')
 const pref=add('select',cloud,'');pref.ariaLabel='優先模型'
 for(const [id,label] of [['','依任務選擇'],['Qwen4','優先 Qwen4'],['DeepSeek','優先 DeepSeek']])pref.add(new Option(label,id))
 pref.value=preferred
 const choices=add('select',cloud,'');choices.ariaLabel='選擇模型'
 const live=add('p',cloud,'');live.role='status'
 const refreshButton=add('button',cloud,'重新偵測')
 const fields={}
 for(const [v,url] of Object.entries({zen:'https://opencode.ai/auth',nvidia:'https://build.nvidia.com/qwen/qwen4-35b-a3b',router:'https://openrouter.ai/settings/keys',google:'https://aistudio.google.com/apikey',groq:'https://console.groq.com/keys'})){
  const box=add('div',cloud,''),a=add('a',box,vendors[v]+' 金鑰 ↗')
  a.href=url;a.target='_blank';a.rel='noopener noreferrer'
  const input=add('input',box,'');input.type='password';input.placeholder=v==='zen'?'選填，可先試用免費端點':vendors[v]+' API Key';input.autocomplete='off';input.value=typeof keys[v]==='string'?keys[v]:''
  fields[v]={input,box}
 }
 const zenLabel=add('label',fields.zen.box,''),zen=add('input',zenLabel,'')
 zen.type='checkbox';zen.checked=allowZen;zen.style.width='auto'
 zenLabel.append(' 允許 OpenCode 限時免費模型')
 const note=add('p',cloud,'')
 const label=add('label',cloud,''),check=add('input',label,'');check.type='checkbox';check.style.width='auto'
 label.append(' 我只使用未開通計費的免費帳號。NVIDIA 僅限開發者原型測試。')
 const warn=add('p',d,'');warn.role='alert'
 const save=add('button',d,'套用模式');save.className='primary'
 let started=false,pool=[]
 function render(){
  const v=select.value,single=v==='cloud',m=pool.find(x=>x.id===choices.value)
  builtIn.hidden=v!=='local';save.hidden=!builtIn.hidden
  if(!builtIn.hidden)updatePacks()
  detail.textContent={mine:'',zero:'直接查筆記或用 E5 排序。聯網時，一般問題可逐次確認送出。',local:'不用帳號或 API 金鑰。首次下載請開聯網，之後可離線切換。問題與筆記留在裝置。四款模型都能在「紀錄」建議標籤。4B 較占記憶體，請先存檔並關閉多餘分頁。手機建議先試 0.8B 或 2B。',cloud:'只使用指定模型。若無法使用，改列本機原文。',auto:'查詢免費清單，依優先順序與評分嘗試，最多六個模型。'}[v]
  mine.hidden=v!=='mine'||!networkOn()
  if(!mine.hidden)chooseAccount??=connectPanel(mine,()=>{
   if(mode==='mine'){mode='zero';refresh()}
  })
  cloud.hidden=!single&&v!=='auto'
  if(cloud.hidden)return
  pref.hidden=single;choices.hidden=!single
  for(const [k,f] of Object.entries(fields))f.box.hidden=single?k!==m?.vendor:['google','groq'].includes(k)
  zenLabel.hidden=single
  label.hidden=single?!m?.manual&&m?.vendor!=='nvidia':!fields.nvidia.input.value.trim()
  note.textContent=(single&&m?.manual?'此服務無法驗證帳號費率，付費帳號可能扣款，僅允許手動選擇。':'清單僅代表有上架，帳號餘額與限流要等請求才知道。OpenRouter 價格上限為零。')+' 請使用自己的金鑰，僅留在本頁記憶體，重整即清除。傳送前可檢查摘錄與供應商。'
  if(!started&&networkOn())update()
 }
 async function update(){
  started=true;refreshButton.disabled=true;live.textContent='查詢免費模型中…'
  const keep=choices.value||first,failed=await scan()
  pool=[...models,...manual]
  choices.replaceChildren()
  for(const m of pool)choices.add(new Option(m.name+' · '+vendors[m.vendor]+(m.manual?'（需確認免費帳號）':''),m.id))
  if(pool.some(x=>x.id===keep))choices.value=keep
  else if(!models.length)choices.selectedIndex=-1
  const names=['Qwen4','DeepSeek'].map(f=>{
   const sources=[...new Set(models.filter(m=>m.family===f).map(m=>vendors[m.vendor]))]
   return f+' · '+(sources.join('、')||'未偵測到免費端點')
  })
  live.textContent=names.join('\n')+'\n共 '+models.length+' 個候選模型'+(failed.length?' · 無法查詢 '+failed.map(x=>vendors[x]).join('、'):'')
  refreshButton.disabled=false;render()
 }
 refreshButton.onclick=update
 select.onchange=choices.onchange=fields.nvidia.input.oninput=render;render()
 save.onclick=()=>{
  if(select.value!=='zero'&&!networkOn())return warn.textContent=offlineMessage
  if(select.value==='mine'){
   if(!chooseAccount?.())return warn.textContent='請先連結帳號並選取模型。'
   mode='mine';remember(null);refresh();d.close();return
  }
  let next={}
  const chosen=pool.find(m=>m.id===choices.value)
  if(!cloud.hidden){
   if(select.value==='cloud'&&(!chosen||refreshButton.disabled))return warn.textContent='請先確認指定模型。'
   for(const [v,{box,input}] of Object.entries(fields)){
    if(box.hidden)continue
    if(v==='zen'&&(select.value==='cloud'||zen.checked))next.zen=true
    if(!input.value.trim()||v==='zen'&&!next.zen)continue
    if(!/^[-a-zA-Z0-9_.]{12,300}$/.test(input.value.trim()))return warn.textContent='請檢查 '+vendors[v]+' 金鑰。'
    next[v]=input.value.trim()
   }
   if(!Object.keys(next).length)return warn.textContent='請允許免費端點或填入對應的免費金鑰。'
   if((next.nvidia||next.google||next.groq)&&!check.checked)return warn.textContent='請確認使用免費帳號，或清空該金鑰。'
  }
  if(select.value==='cloud'){first=chosen.id;chosenName=chosen.name}
  for(const v of Object.keys(next))if(keys[v]!==next[v])blocked.delete(v)
  preferred=pref.value;allowZen=zen.checked;keys=next;mode=select.value;remember(null);pack=null;refresh();d.close()
 }
 const count=Object.values(stats()).flat().reduce((a,b)=>a+b,0)
 add('p',d,'本機選模學習 · '+count+' 次評分。只儲存各任務的好評與負評次數，不修改供應商模型。')
 add('button',d,'清除評分').onclick=()=>{localStorage.removeItem('echoVotes');d.close()}
 add('button',d,'清空金鑰並回到原文').onclick=()=>forgetAccounts(true)
}
function consent(list,prompt,general){
 const d=panel('確認本次傳送')
 add('p',d,list.map(x=>vendors[x.vendor]+' · '+x.name).join(' → ')+(general?' · 一般問答，僅傳下方文字':' → 本機原文'))
 add('p',d,'下列文字會由本機直接傳給所列服務，遇限流、金鑰或服務異常才依序改送上述其他來源。免費服務可能留存內容。請移除敏感資訊。錄音和圖片不會傳送。')
 const t=add('textarea',d,'');t.value=prompt;t.rows=7;t.maxLength=14000
 return new Promise(resolve=>{
  d.addEventListener('close',()=>resolve(''),{once:true})
  add('button',d,general?'取消':'只看原文').onclick=()=>d.close()
  add('button',d,'同意並送出').onclick=()=>{resolve(t.value.trim());d.close()}
 })
}
export async function suggestLabel(text){
 if(alive)throw Error('請等待上一個問題完成。')
 if(!usingOpen()){settings('local');throw Error('請選用一個已下載的開源模型，再按「產生建議」。')}
 alive=true
 try{
  const result=await local(text,false,true)
  if(result.log?.length)throw Error(result.log[0])
  return result.classification||''
 }finally{alive=null}
}
async function local(prompt,general,classify=false){
 const m=pack
 if(!m)return {log:['請先選擇內建開源模型。']}
 const task=async lock=>{
  if(!lock)return {log:['另一個分頁正在使用模型。請等候它完成。']}
  const prior=localStorage.echoModelInUse
  if(prior&&!confirm('上次生成未正常結束。若分頁曾關閉，建議改選較小的模型。仍要使用 '+m.name+'？'))return {log:['已取消。']}
  const d=panel(m.name)
  d.querySelector('.netSwitch').hidden=true
  const status=add('p',d,'正在核對模型檔…');status.role='status'
  d.querySelector('button:last-child').textContent='取消'
  const controller=new AbortController(),signal=controller.signal
  const stop=()=>controller.abort()
  d.addEventListener('close',stop,{once:true})
  window.addEventListener('pagehide',stop,{once:true})
  const timer=setTimeout(stop,10*60*1000)
  try{
   localStorage.echoModelInUse=m.id
   const [{modelFile},{generate}]=await Promise.all([import('./model-cache.mjs'),import('./model-run.js')])
   const file=await modelFile(m)
   if(!file)return {log:['未找到可驗證的模型。請至「內建開源模型」移除舊檔後重新下載。']}
   signal.throwIfAborted()
   const result=await generate(m,file,prompt,general,signal,text=>status.textContent=text,classify)
   if(signal.aborted)return {log:['已停止生成。']}
   if(result.answer&&globalThis.OpenCC&&!/[ぁ-ヿ가-힣]/u.test(result.answer))result.answer=OpenCC.Converter({from:'cn',to:'tw'})(result.answer)
   return result
  }catch(e){return {log:[signal.aborted?'已停止生成。':/^[\u3400-\u9fff]/.test(e.message)?e.message:'裝置無法完成這次回答，請嘗試較小的模型。']}}
  finally{
   clearTimeout(timer);window.removeEventListener('pagehide',stop)
   d.removeEventListener('close',stop);d.close()
   localStorage.removeItem('echoModelInUse')
  }
 }
 return navigator.locks?.request?navigator.locks.request('echo-generation-v1',{ifAvailable:true},task):task(true)
}
export async function answerAI(task,instruction,source){
 const general=task==='一般問答'
 if(!general&&mode==='zero')return {}
 if(!usingOpen()&&!networkOn())return {log:[offlineMessage]}
 const gate=networkSession()
 // The no-key route is opt-in for general questions only. It receives no library data.
 const anonymous=general&&mode==='zero'
 const chosenKeys=anonymous?{zen:true}:keys
 if(alive)return {log:['已有任務執行中']}
 alive=true
 try{
  const prompt=general?instruction.slice(0,1200):instruction.slice(0,1500)+'\n摘錄'+(source.length>4300?'（限前 4300 字）':'')+'\n'+source.slice(0,4300)
  if(mode==='mine')return await askConnected(prompt,general,panel)
  if(mode==='local')return await local(prompt,general)
  if(!navigator.onLine)return {log:['目前離線']}
  const failed=await scan()
  if(gate.aborted)return {log:[offlineMessage]}
  const list=plan({mode:anonymous?'auto':mode,keys:chosenKeys,task,first,stats:stats(),models:[...models,...manual],preferred,blocked})
  const hint=failed.filter(v=>chosenKeys[v]).map(v=>vendors[v]+' 清單查詢失敗')
  if(!list.length)return {log:[...hint,'目前沒有可用的免費端點，請稍後再試，或在 AI 模型設定選擇其他服務。']}
  if(mode==='auto'&&preferred&&!list.some(m=>m.family===preferred))hint.push(preferred+' 目前無可用免費路由，改用其他來源')
  const approved=await consent(list,prompt,general)
  if(gate.aborted)return {log:[offlineMessage]}
  if(!approved)return {log:['未送出']}
  const send=(url,options)=>{
   gate.throwIfAborted()
   return direct(url,options)
  }
  const result=await runPlan(list,chosenKeys,approved,send,blocked,general)
  if(gate.aborted)return {log:[offlineMessage]}
  return {...result,log:[...hint,...result.log],task}
 }finally{alive=null}
}
export function vote(parent,r){
 if(!r.model)return
 const row=add('div',parent,'');row.className='row'
 ;['有幫助','不適用'].forEach((label,i)=>{
  add('button',row,label).onclick=()=>{
   const s=stats(),k=r.task+r.model.id
   s[k]??=[0,0];s[k][i]++;localStorage.echoVotes=JSON.stringify(s);row.textContent='已更新本機「'+r.task+'」選模偏好'
  }
 })
}
