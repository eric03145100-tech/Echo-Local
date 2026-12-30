import {fit,combine} from './adapt.js'
let history=[],enabled=true,field='',pending=new Set(),timer,store,locked,notice='',cache
const key='personal-v1'
function saveQueue(){
 try{localStorage.echoPending=JSON.stringify([...pending])}catch{}
}
export function personal(f=field){
 if(!enabled)return null
 if(!cache||cache.f!==f)cache={f,w:combine(history,f)}
 return cache.w
}
export function focusField(f){field=f}
function status(){
 const el=document.getElementById('trainState')
 if(!el)return
 const last=history.at(-1)
 el.textContent=notice||(!enabled?'已暫停，停用個人權重':pending.size?'等候空閒時自動訓練':!last?'已開啟，等待手記或修正':'已學習 '+history.reduce((n,r)=>n+r.count,0)+' 筆 · 最近更新 '+new Date(last.time).toLocaleString('zh-TW'))
}
export async function initPersonal(io,busy){
 store=io;locked=busy
 history=await store.get(key)||[]
 enabled=localStorage.echoPersonal!=='off'
 if(enabled){
  try{pending=new Set(JSON.parse(localStorage.echoPending||'[]'))}catch{}
  if(pending.size)schedule()
 }
 const box=document.createElement('details')
 box.innerHTML='<summary>自動學習 · <span id="trainState"></span></summary><p>儲存手記、修正文字或標星後，空閒時自動更新本機語言模型。用於同科目的檢索排序與本機 Qwen 選字。僅保留最近 32 份檔案的有限訓練權重。雲端模型本身不會被改寫。</p><label><input style="width:auto" type="checkbox"> 啟用個人學習</label> <button>清除個人權重並暫停</button>'
 document.getElementById('actionsMenu').append(box)
 const toggle=box.querySelector('input')
 toggle.checked=enabled
 toggle.onchange=()=>{
  enabled=toggle.checked;localStorage.echoPersonal=enabled?'on':'off'
  if(!enabled){pending.clear();saveQueue()}
  window.dispatchEvent(new CustomEvent('echo-personal'))
  status()
 }
 box.querySelector('button').onclick=async()=>{
  if(!confirm('清除這台裝置的個人語言模型和語音微調，並暫停學習？原始筆記不變。'))return
  toggle.checked=false;toggle.onchange();window.dispatchEvent(new CustomEvent('echo-personal',{detail:'clear'}));cache=null;history=[];notice=''
  try{await store.put(key,[])}catch{notice='無法清除本機權重，請重試'}
  status()
 }
 status()
}
function schedule(){
 clearTimeout(timer)
 timer=setTimeout(train,900)
}
export function queueFit(doc){
 if(!store||!enabled)return
 pending.add(doc.id);saveQueue();status();schedule()
}
async function train(){
 if(!enabled||!pending.size)return
 if(locked()||document.hidden)return schedule()
 const id=pending.values().next().value
 try{
  const doc=await store.get('s'+id)
  if(!enabled||locked())return schedule()
  if(!pending.has(id))return
  pending.delete(id)
  const row=doc&&fit(doc)
  const old=history.find(x=>x.id===id)
  if(old?.signature!==row?.signature){
   const next=history.filter(x=>x.id!==id)
   if(row)next.push({...row,id,time:Date.now()})
   const recent=next.slice(-32)
   await store.put(key,recent)
   if(localStorage.echoPersonal!=='off'){history=recent;cache=null}
  }
  notice=''
 }catch{pending.delete(id);notice='訓練暫停，無法讀寫本機資料'}
 saveQueue();status();if(pending.size)schedule()
}
