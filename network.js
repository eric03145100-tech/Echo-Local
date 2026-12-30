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
export const offlineMessage='連網已關閉。可在「連網」開關啟用外部服務。'
function paint(b){
 const disconnected=allowed&&navigator.onLine===false
 b.setAttribute('role','switch')
 b.setAttribute('aria-checked',String(allowed))
 b.setAttribute('aria-label',disconnected?'允許連網，目前裝置離線':'允許連網')
 b.dataset.disconnected=String(disconnected)
 b.title=disconnected?'裝置離線，仍可錄音和匯入檔案。按下可關閉連網。':allowed?'關閉連網並清除本頁 AI 金鑰':'開啟連網，使用選用的外部服務'
 b.textContent=disconnected?'已離線':allowed?'連網開':'連網關'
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
 // Physical connectivity and the user's permission are independent. Losing
 // Wi-Fi must not change the saved preference or clear in-progress notes.
 const refresh=()=>document.querySelectorAll('.netSwitch').forEach(paint)
 window.addEventListener('online',refresh)
 window.addEventListener('offline',refresh)
 window.addEventListener('storage',e=>{if(e.key===key||e.key===null)apply(saved())})
 window.addEventListener('pageshow',()=>{apply(saved());refresh()})
}
export async function serviceFetch(url,options={}){
 if(!allowed)throw Error(offlineMessage)
 if(typeof navigator!=='undefined'&&navigator.onLine===false)throw Error('裝置目前離線，請連上網路後再試。')
 const gate=session.signal, timeout=options.signal
 if(!timeout)return fetch(url,{...options,signal:gate})
 if(AbortSignal.any)return fetch(url,{...options,signal:AbortSignal.any([gate,timeout])})
 const joint=new AbortController(),abort=()=>joint.abort()
 if(timeout.aborted)abort()
 for(const signal of [gate,timeout])signal.addEventListener('abort',abort,{once:true,signal:joint.signal})
 return fetch(url,{...options,signal:joint.signal})
}
