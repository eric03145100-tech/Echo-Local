if('serviceWorker' in navigator && !['127.0.0.1','appassets.androidplatform.net'].includes(location.hostname)){
 const sw=navigator.serviceWorker
 let initial=sw.controller,started=false,switched=false
 // Only an untouched start screen can follow a new controller automatically.
 // Once work starts, keep this document until the user opens Echo again.
 const markStarted=()=>{started=true}
 for(const name of ['pointerdown','touchstart','keydown','beforeinput','input','change','paste','drop','click','play']){
  window.addEventListener(name,markStarted,{capture:true,once:true,passive:true})
 }
 const prepare=worker=>worker?.postMessage('prepare-models')
 sw.addEventListener('controllerchange',()=>{
  const next=sw.controller
  if(!next)return
  const upgrade=initial&&initial!==next
  initial=next
  prepare(next)
  if(!upgrade||switched||started||document.hidden||document.querySelector('dialog[open],#studio:not([hidden])'))return
  if(document.getElementById('note')?.value||document.getElementById('title')?.value)return
  switched=true
  location.reload()
 })
 sw.register('./sw.js',{updateViaCache:'none'}).then(reg=>{
  let lastCheck=0
  function check(force=false){
   if(document.hidden||navigator.onLine===false||reg.installing||!reg.active)return
   if(!force&&Date.now()-lastCheck<5*60*1000)return
   lastCheck=Date.now()
   reg.update().catch(()=>{}) // Keep the last complete offline version.
  }
  check()
  window.addEventListener('online',()=>check(true))
  document.addEventListener('visibilitychange',()=>check())
  window.addEventListener('pageshow',e=>{if(e.persisted)check(true)})
  setInterval(()=>check(),30*60*1000)
  return sw.ready
 }).then(reg=>prepare(reg.active)).catch(()=>{
  document.getElementById('syncState').textContent='離線快取未完成。仍可使用本機檔案庫。'
 })
}
if(window.EchoFiles){
 let active=false
 document.addEventListener('click',async e=>{
  const a=e.target.closest('a[download]')
  if(!a||!a.href.startsWith('blob:'))return
  e.preventDefault()
  if(active)return
  active=true
  try{
   const b=await (await fetch(a.href)).blob()
   if(!EchoFiles.start(a.download))throw Error()
   for(let i=0;i<b.size;i+=196608){
    const bytes=new Uint8Array(await b.slice(i,i+196608).arrayBuffer())
    let s=''
    for(let j=0;j<bytes.length;j+=8192)s+=String.fromCharCode(...bytes.subarray(j,j+8192))
    if(!EchoFiles.write(btoa(s)))throw Error()
   }
   EchoFiles.finish()
  }catch{EchoFiles.abort();alert('無法另存，請檢查可用空間。')}
  finally{active=false}
 },true)
}

if(document.querySelector('#rec')&&(window.EchoFiles||location.origin==='http://127.0.0.1:48931')){
 const rec=document.querySelector('#rec'), button=document.createElement('button')
 rec.parentElement.after(button)
 button.style.cssText='margin:12px 0;width:100%;min-height:46px'
 const desktop=async action=>{
  const r=await fetch('/background',{method:'POST',headers:{'X-Echo':'local'},body:action})
  if(!r.ok)throw Error()
  return r.text()
 }
 const refresh=async()=>{
  try{
   const state=window.EchoFiles?EchoFiles.status():await desktop('status')
   button.hidden=state==='unsupported'
   button.textContent='背景錄音 · '+state
   button.dataset.running=String(['錄音中','啟動中','已暫停','正在儲存'].includes(state))
  }catch{button.textContent='無法連線到背景錄音服務'}
 }
 button.onclick=async()=>{
  if(window.EchoFiles)return EchoFiles.background()
  const active=button.dataset.running==='true'
  if(!confirm(active?'停止背景錄音並存入個人資料夾下的 EchoLocal？':'開始背景錄音？請確認已取得同意。可關閉分頁，請保留 Echo 程序。回到此處停止，音檔存入個人資料夾下的 EchoLocal。'))return
  try{await desktop(active?'stop':'start');await refresh()}catch{alert('背景服務無法使用')}
 }
 refresh();setInterval(()=>{if(!document.hidden)refresh()},1200)
}
