// Only these immutable Q4_K_M packs can be installed. No cloud credentials.
export const packs=[
 {
  "id": "Qwen3.5-2B",
  "url": "https://huggingface.co/unsloth/Qwen3.5-2B-GGUF/resolve/f6d5376be1edb4d416d56da11e5397a961aca8ae/Qwen3.5-2B-Q4_K_M.gguf",
  "size": 1280835840,
  "sha": "aaf42c8b7c3cab2bf3d69c355048d4a0ee9973d48f16c731c0520ee914699223",
  "name": "千問 3.5 · 2B",
  "use": "推薦先試，適合課堂問答與重點整理。"
 },
 {
  "id": "Qwen3.5-4B",
  "url": "https://huggingface.co/unsloth/Qwen3.5-4B-GGUF/resolve/e87f176479d0855a907a41277aca2f8ee7a09523/Qwen3.5-4B-Q4_K_M.gguf",
  "size": 2740937888,
  "sha": "00fe7986ff5f6b463e62455821146049db6f9313603938a70800d1fb69ef11a4",
  "name": "千問 3.5 · 4B",
  "use": "適合複雜講義，載入較慢，需較多記憶體。"
 },
 {
  "id": "DeepSeek-R1-Distill-Qwen-1.5B",
  "url": "https://huggingface.co/unsloth/DeepSeek-R1-Distill-Qwen-1.5B-GGUF/resolve/3cb4d15544a2a5e07439592b9a0965b6445fbd34/DeepSeek-R1-Distill-Qwen-1.5B-Q4_K_M.gguf",
  "size": 1117321312,
  "sha": "f3bdf9cf31dee4b57ae4e455a1cb0d01b5c2c1b50d72d3112141c195506c2840",
  "name": "DeepSeek R1 · 1.5B",
  "use": "蒸餾版，適合推理問題。生成可能較久。"
 },
 {
  "id": "Qwen3.5-0.8B",
  "url": "https://huggingface.co/unsloth/Qwen3.5-0.8B-GGUF/resolve/6ab461498e2023f6e3c1baea90a8f0fe38ab64d0/Qwen3.5-0.8B-Q4_K_M.gguf",
  "size": 532517120,
  "sha": "bd258782e35f7f458f8aced1adc053e6e92e89bc735ba3be89d38a06121dc517",
  "name": "千問 3.5 · 0.8B",
  "use": "適合短問短答，下載量最小。"
 }
]
const preference='echo.open-model.v1'
export function selectedPack(){
 try{return packs.find(x=>x.id===localStorage.getItem(preference))}catch{return null}
}
export function remember(pack){
 try{if(pack)localStorage.setItem(preference,pack.id);else localStorage.removeItem(preference)}catch{}
}
export const sizeLabel=n=>n>=1e9?(n/1e9).toFixed(2)+' GB':Math.ceil(n/1e6)+' MB'
export function picker(parent,{current,use,removed,online}){
 const d=parent.closest('dialog')
 let job=null,revision=0
 const choices=new Map()
 const notice=document.createElement('p')
 notice.className='openNotice';notice.role='status';notice.hidden=true
 const make=(tag,root,text,css='')=>{
  const el=document.createElement(tag);el.textContent=text;el.className=css;root.append(el);return el
 }
 function message(text){notice.hidden=!text;notice.textContent=text;if(text&&!job)notice.scrollIntoView({block:'nearest'})}
 const abort=()=>job?.abort()
 const meter=make('progress',parent,'');meter.max=100;meter.setAttribute('aria-label','下載進度')
 const stop=make('button',parent,'暫停下載');stop.onclick=abort
 parent.prepend(notice)
 function lock(value){
  stop.hidden=meter.hidden=!value
  for(const el of d.querySelectorAll('select, .openItem button'))el.disabled=value
 }
 async function install(m){
  if(job)return
  if(!online())return message('第一次安裝請先開啟右上角「連網」。下載完成後可關閉連網。')
  const controller=job=new AbortController()
  lock(true);meter.value=0;stop.scrollIntoView({block:"center"})
  try{
   message('正在檢查可用空間…')
   const {downloadModel}=await import('./model-cache.mjs')
   const file=await downloadModel(m,controller.signal,n=>{
    const p=Math.floor(100*n/m.size)
    if(meter.value!==p||!n)message(p===100?'正在核對檔案…':'正在下載 '+m.name+' · '+p+'%')
    meter.value=p
   })
   if(!controller.signal.aborted&&d.open&&online()&&file.size===m.size)use(m)
  }catch(e){message(controller.signal.aborted||e.name==='AbortError'?'已暫停。可稍後繼續下載。':/^[\u3400-\u9fff]/.test(e.message)?e.message:'下載中斷，請確認網路及空間後再試。')}
  finally{job=null;lock(false);if(d.open)refresh()}
 }
 for(const m of packs){
  const item=make('div',parent,'','openItem')
  const title=make('strong',item,m.name)
  const line=make('small',item,m.use)
  const controls=make('div',item,'','openTools')
  const label=make('span',controls,sizeLabel(m.size))
  const del=make('button',controls,'移除');del.setAttribute('aria-label','移除 '+m.name)
  const select=make('button',controls,'檢查中…','primary')
  select.setAttribute('aria-label','選用 '+m.name)
  del.hidden=true;select.disabled=true
  del.onclick=async()=>{
   if(job||!confirm('移除 '+m.name+' 的模型檔？你的錄音與筆記都會保留。'))return
   try{
    const {removeModel}=await import('./model-cache.mjs')
    await removeModel(m)
    if(current()?.id===m.id)removed()
    message('已移除 '+m.name+'。')
    refresh()
   }catch{message('移除失敗，請先結束使用模型的其他頁面。')}
  }
  choices.set(m,{item,select,del,label})
 }
 async function refresh(){
  const rev=++revision
  if(job)return
  try{
   const {cachedSize}=await import('./model-cache.mjs')
   await Promise.all(packs.map(async m=>{
    const n=await cachedSize(m)
    if(rev!==revision||job)return
    const {item,select,del,label}=choices.get(m),ready=n===m.size,active=ready&&current()?.id===m.id
    item.classList.toggle('active',active)
    select.textContent=active?'使用中':ready?'切換':n&&n<m.size?'繼續下載':n?'重新下載':'下載並使用'
    label.textContent=(ready?'已下載 · ':n&&n<m.size?Math.floor(100*n/m.size)+'% · ':'')+sizeLabel(m.size)
    select.disabled=false;del.hidden=!n
    select.onclick=()=>{if(!job)ready?use(m):install(m)}
   }))
  }catch{message('目前無法使用模型儲存空間，請確認瀏覽器的網站資料權限。')}
 }
 lock(false)
 make('small',parent,'Q4_K_M 量化檔由 Hugging Face 提供。下載後可離線使用。移除網站資料會一併移除模型和筆記，請先備份。','openFoot')
 d.addEventListener('close',abort,{once:true})
 return refresh
}
