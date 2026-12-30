import {validDelta,improved,safeTranscript,sampleOK,language} from './whisper-fit.js'

const storeKey='asrFit-v1'
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('')
const fingerprint=e=>digest(new TextEncoder().encode(JSON.stringify([e.t,e.end,e.text])))
const eligible=e=>e?.kind==='錄音初稿'&&typeof e.original==='string'&&e.original.trim()!==e.text.trim()&&!e.unknown&&Number.isFinite(e.t)&&e.t>=0&&Number.isFinite(e.end)
export async function segment(get,d,e){
 const start=Math.round(e.t*16000),end=Math.round(e.end*16000)
 if(!eligible(e)||end-start<8000||end-start>208000||!language(d.lang||e.detected,e.text))return
 const pcm=new Float32Array(end-start)
 let pos=0
 for(let i=0;i<d.parts&&pos<end;i++){
  const a=await get(d.id+':'+i)
  if(!(a instanceof Int16Array)||!a.length)return
  const next=pos+a.length
  for(let j=Math.max(pos,start);j<Math.min(next,end);j++)pcm[j-start]=a[j-pos]/32768
  pos=next
 }
 if(pos<end||!sampleOK(pcm,e.text))return
 return {pcm,text:e.text,lang:d.lang||e.detected,hash:await digest(pcm)}
}
export async function initSpeech({get,put,doc,busy,release,scope,tw}){
 const key=d=>JSON.stringify([scope(d),d.lang||''])
 const enabled=()=>localStorage.echoSpeech!=='off'&&localStorage.echoPersonal!=='off'
 let list=[],timer,active,cancel,rev=0,chain=Promise.resolve(),notice=''
 const box=document.createElement('details')
 box.id='speechFit'
 box.innerHTML='<summary>語音微調</summary><p id="speechStatus" role="status"></p><p>在「紀錄」修正並儲存 3 段不同錄音的初稿。開著 Echo，空閒時會自動微調本機 Whisper 的 768 個參數。每科與語言各採最近 7 段，留 1 段驗證。驗證改善才套用到後續辨識。手動指定的 99 種 Whisper 語言皆可嘗試。自動模式依偵測語言建立校正範例。混合模式、粵語近似與台語助手不參與微調。每段 0.5 至 13 秒。可能耗電。</p><label><input type="checkbox" style="width:auto"> 在本機自動微調</label><div class="row"><button>重新驗證</button><button>還原上次微調</button><button>清除微調並暫停</button></div><small>微調權重留在本機，不會上傳。原始錄音及文字仍依你的備份設定處理。</small>'
 document.getElementById('actionsMenu').append(box)
 const status=box.querySelector('p'),toggle=box.querySelector('input'),[retry,undo,clear]=box.querySelectorAll('button')
 const find=()=>doc()&&list.find(p=>p.key===key(doc()))
 function display(){
  const p=find(),count=p?.refs.length||0
  toggle.disabled=localStorage.echoPersonal==='off'
  toggle.checked=enabled()
  retry.disabled=!enabled()||count<3||!!active
  undo.disabled=!p?.canUndo||!!active
  status.textContent=notice||(!enabled()?(toggle.disabled?'個人學習已停用':'已暫停，使用原模型'):active===p&&p?'正在本機微調，錄音優先':p?.queued?'已排入微調，等待空閒':p?.report||'等待校正 '+count+'/3')
 }
 const run=fn=>chain=chain.then(fn).catch(()=>{notice='無法儲存微調，請確認裝置空間。';display()})
 function schedule(){
  clearTimeout(timer);display()
  if(enabled()&&!document.hidden&&!active&&list.some(p=>p.queued))timer=setTimeout(train,3000)
 }
 function interrupt(){
  rev++;cancel?.();active=null;schedule()
 }
 async function save(){
  await put(storeKey,list)
  localStorage.echoSpeechUpdate=crypto.randomUUID()
  schedule()
 }
 async function check(p,readAudio=false){
  const refs=[],samples=[]
  for(const ref of p.refs){
   const d=await get('s'+ref.id),e=d?.events.find(x=>x.id===ref.eid)
   if(!d||d.trash||p.key!==key(d)||!eligible(e)||await fingerprint(e)!==ref.fp)continue
   if(readAudio){
    const a=await segment(get,d,e)
    if(a?.hash!==ref.hash)continue
    samples.push(a)
   }
   refs.push(ref)
  }
  return {refs,samples}
 }
 function reset(p,refs){
  Object.assign(p,{refs,weights:null,previous:null,canUndo:false,queued:refs.length>=3,report:''})
 }
 function focus(){
  interrupt()
  return run(async()=>{
   let dirty=false
   for(const p of list){
    const {refs}=await check(p)
    if(refs.length!==p.refs.length){reset(p,refs);dirty=true}
   }
   if(dirty)await save()
   schedule()
  })
 }
 function review(d,e){
  if(e.kind!=='錄音初稿')return
  interrupt()
  return run(async()=>{
   notice=''
   const k=key(d)
   let p=list.find(x=>x.key===k)
   if(p?.refs.some(r=>r.id===d.id&&r.eid===e.id)){
    const {refs}=await check(p)
    if(refs.length!==p.refs.length)reset(p,refs)
   }
   if(!enabled()||d.trash||!eligible(e))return save()
   const a=await segment(get,d,e)
   if(!a){notice='這段未加入，請確認語言、音量和長度。';return save()}
   if(!p){p={key:k,refs:[]};list.unshift(p);list.length=Math.min(32,list.length)}
   if(!p.refs.some(r=>r.hash===a.hash)){
    p.refs.unshift({id:d.id,eid:e.id,fp:await fingerprint(e),hash:a.hash})
    // The oldest correction remains independent of every gradient, also across rounds.
    if(p.refs.length>7){p.refs.length=7;reset(p,p.refs)}
    p.queued=p.refs.length>=3;p.report=''
   }
   await save()
  })
 }
 function invoke(data){
  return new Promise((ok,no)=>{
   const w=new Worker('./voice.js',{type:'module'})
   const finish=(err,out)=>{clearTimeout(limit);cancel=null;w.terminate();err?no(Error(err)):ok(out)}
   const limit=setTimeout(()=>finish('等待逾時'),150000)
   cancel=()=>finish('已暫停')
   w.onmessage=e=>finish(e.data.error,e.data)
   w.onerror=()=>finish('裝置資源不足')
   try{w.postMessage(data)}catch{finish('無法啟動微調')}
  })
 }
 async function train(){
  if(!navigator.locks)return fitWhenIdle()
  await navigator.locks.request('echo-speech-fit',{ifAvailable:true},lock=>lock?fitWhenIdle():schedule())
 }
 async function fitWhenIdle(){
  if(active||!enabled()||document.hidden)return
  if(busy())return schedule()
  const p=list.find(v=>v.queued)
  if(!p)return
  active=p;const token=++rev
  const stopped=()=>token!==rev||busy()||!enabled()||document.hidden
  try{
   const {refs,samples}=await check(p,true)
   if(stopped())return
   if(refs.length!==p.refs.length){reset(p,refs);return await save()}
   const hold=samples.pop()
   release();display()
   // A tab killed by the OS must not restart the same heavy job on every reload.
   await put(storeKey,list.map(x=>x===p?{...x,queued:false,report:'上次微調中斷，可重新驗證'}:x))
   if(stopped())return
   const fit=await invoke({mode:'fit',samples:[hold,...samples],weights:p.weights})
   if(stopped())return
   if(!validDelta(fit.candidate))throw Error('無效的模型參數')
   const test=await invoke({mode:'evaluate',samples:[hold],weights:fit.candidate})
   const fresh=await check(p,true)
   if(stopped())return
   if(fresh.refs.length!==refs.length){reset(p,fresh.refs);return await save()}
   let better=improved(fit.baseline,test.baseline),reason=''
   if(better){
    const decode=weights=>invoke({mode:'check',pcm:hold.pcm,lang:hold.lang,weights})
    const before=await decode(p.weights)
    if(stopped())return
    const after=await decode(fit.candidate)
    if(stopped())return
    better=safeTranscript(tw(hold.text),tw(before.text),tw(after.text))
    if(!better)reason=' · 逐字稿未通過檢查'
    const final=await check(p,true)
    if(stopped())return
    if(final.refs.length!==refs.length){reset(p,final.refs);return await save()}
   }
   p.queued=false
   if(better){
    p.checked=true;p.previous=p.weights||null;p.weights=fit.candidate;p.canUndo=true
   }
   p.report=(better?'已套用':'保留原模型')+' · 訓練 '+fit.trained+' 段，驗證 1 段 · 損失 '+fit.baseline.loss.toFixed(4)+' → '+test.baseline.loss.toFixed(4)+reason
   await save()
  }catch(err){
   if(!stopped()){
    p.queued=false;p.report='微調失敗，沿用現有模型。'+err.message.slice(0,80)
    await save().catch(()=>{notice='無法儲存微調結果'})
   }
  }finally{
   if(token===rev){active=null;schedule()}
  }
 }
 toggle.onchange=()=>{localStorage.echoSpeech=toggle.checked?'on':'off';notice='';interrupt()}
 retry.onclick=()=>{const p=find();if(p&&p.refs.length>=3){p.queued=true;notice='';run(save)}}
 undo.onclick=()=>{const p=find();if(p?.canUndo){interrupt();p.weights=p.previous;p.previous=null;p.canUndo=false;p.queued=false;p.report='已還原上次微調';run(save)}}
 function wipe(){
  localStorage.echoSpeech='off';interrupt()
  return run(async()=>{list=[];notice='';await save()})
 }
 clear.onclick=()=>{if(confirm('清除本機所有科目的語音微調？原始錄音和筆記會保留。'))wipe()}
 window.addEventListener('echo-personal',e=>e.detail==='clear'?wipe():interrupt())
 document.addEventListener('visibilitychange',()=>document.hidden?interrupt():focus())
 window.addEventListener('storage',e=>{
  if(e.key==='echoSpeech'||e.key==='echoPersonal')interrupt()
  if(e.key==='echoSpeechUpdate'){
   interrupt()
   run(async()=>{await read();schedule()})
  }
 })
 async function read(){
  list=(await get(storeKey)||[]).filter(p=>Array.isArray(p.refs)&&p.refs.length<=7&&(!p.weights||validDelta(p.weights))&&(!p.previous||validDelta(p.previous)))
  for(const p of list)if(p.weights&&!p.checked)reset(p,p.refs)
 }
 await read()
 display()
 return {focus,interrupt,review,current:d=>enabled()&&d&&list.find(p=>p.key===key(d))?.weights||null}
}
