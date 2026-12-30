// Only optional services go through this gate. Application files and the
// loopback recording controls must remain usable while services are paused.
const key='echo.external.v1'
function saved(){
 try{
  const setting=localStorage.getItem(key)
  // Respect explicit offline mode and old backup configurations without consent.
  if(setting===null)return !localStorage.echoMirror&&!localStorage.autoEcho
  return setting==='on'
 }catch{return false}
}
let allowed=saved(), session=new AbortController()
export const networkOn=()=>allowed
export const networkSession=()=>session.signal
export const offlineMessage='聯網已關閉。可在「聯網」開關啟用外部服務。'
function paint(b){
 b.setAttribute('role','switch')
 b.setAttribute('aria-checked',String(allowed))
 b.setAttribute('aria-label','允許聯網')
 b.title=allowed?'關閉聯網並清除本頁 AI 金鑰':'開啟聯網，使用選用的外部服務'
 b.textContent=allowed?'聯網開':'聯網關'
}
function apply(value){
 if(value===allowed)return
 allowed=value
 if(!allowed){session.abort();session=new AbortController()}
 document.querySelectorAll('.netSwitch').forEach(paint)
 window.dispatchEvent(new Event('echo-network'))
}
export function mountNetwork(b){
 b.classList.add('netSwitch');paint(b)
 b.onclick=()=>{
  let sync=false;try{sync=localStorage.echoMirror||localStorage.autoEcho}catch{}
  if(!allowed&&!confirm('允許 Echo 使用外部服務？\n可連線查詢模型、下載額外模型、依內建學科主題向維基百科等公開來源自動補詞及使用雲端備份。AI 送出文字前會再確認。'+(sync?'\n已啟用的私人同步或備份也會恢復，可能傳送音訊與筆記。':'')+'\n本裝置會記住此選擇。關閉後停止新的外部請求，無法撤回已送出的資料。'))return
  const value=!allowed
  try{localStorage.setItem(key,value?'on':'off')}catch{}
  apply(value)
 }
}
if(typeof window!=='undefined'){
 window.addEventListener('storage',e=>{if(e.key===key||e.key===null)apply(saved())})
 window.addEventListener('pageshow',()=>apply(saved()))
}
export async function serviceFetch(url,options={}){
 if(!allowed)throw Error(offlineMessage)
 const gate=session.signal, timeout=options.signal
 if(!timeout)return fetch(url,{...options,signal:gate})
 if(AbortSignal.any)return fetch(url,{...options,signal:AbortSignal.any([gate,timeout])})
 const joint=new AbortController(),abort=()=>joint.abort()
 if(timeout.aborted)abort()
 for(const signal of [gate,timeout])signal.addEventListener('abort',abort,{once:true,signal:joint.signal})
 return fetch(url,{...options,signal:joint.signal})
}
