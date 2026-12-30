import {usable,lessonAction} from './lesson.js'
import {mountImports} from './imports.mjs'
import {mountGain} from './gain.mjs'
import {decodeMedia,checkAbort} from './decode-media.mjs?v=1.0.2'
import {stageAudio,clearAbandonedAudio} from './import-audio.mjs?v=1.0.2'
import {wav} from './wav.mjs?v=1.0.2'
import {mountVideo} from './video.mjs'
import {langName,mountLanguages,mountPrecision} from './languages.mjs'
import {mountTags,tagsOf,fileLabels,fileMatch} from './tags.mjs'
import {mountCommons} from './commons.js'
import {home} from './home.js'
import {mountReview} from './review.js'
let desk,noteMeta,syncTools
import {initSpeech} from './speech.js'
import {study,scope} from './academics.js'
import {mountNetwork} from './network.js'
import {mountStorage} from "./storage.js"
import {initPersonal,queueFit,focusField} from './personal.js'
import {mount,answerAI,vote,modelBusy} from "./models.js"
import {chat} from './chat.js'
import {register} from './publish.js'

import {safety} from './safety.js'
import {zipSync,unzipSync,strToU8,strFromU8} from './vendor.js'
import {publish,headings,sections} from './publish.js'
const $=id=>document.getElementById(id),txt=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt()+';'),id=()=>crypto.randomUUID(),say=s=>$('status').textContent=s
const clock=n=>n==null?'課前':new Date(Math.max(0,n)*1000).toISOString().slice(11,19)
const profiles={
'學生':['大學講義','考前複習','小組討論'],
'大學生':['大學講義','考前複習','實驗紀錄','田野觀察'],
'教師／講師':['教學回顧','備課與教材','學生提問'],
'研究者':['研究訪談','文獻研討','田野觀察','實驗紀錄'],
'專案負責人':['專案會議','進度與風險','需求訪談','設計評圖'],
'工程／製造人員':['技術交接','品質檢討','工地紀錄','產品設計'],
'醫療／社福人員':['個案交接','督導討論','衛教課程'],
'法律／公務人員':['法規研討','政策公聽會','案件紀錄'],
'金融／管理人員':['財務簡報','內控稽核','經營會議'],
'業務／客服人員':['客戶訪談','服務交接','銷售培訓'],
'創作者／劇場工作者':['採訪紀錄','影音企劃'],
'現場與服務人員':['現場巡查','作業交班','服務訓練'],
'自由筆記者':['一般筆記','大學講義','考前複習']}
const hints=[
'種苗 土壤 灌溉 漁獲 輪作','礦床 礦石 地層 採掘','良率 製程 晶圓 公差 產線','負載 電網 變電站 電壓','污水 放流水 水質 廢棄物','放樣 鋼筋 混凝土 都市計畫 容積率','庫存 通路 進貨 毛利','提單 航運 倉儲 配送','旅宿 餐飲 訂房 食安','分鏡 剪輯 混音 景別','資料庫 演算法 API 頻寬','資產 負債 保費 利率','地籍 租賃 權狀 建物','設計 結構 研究 實驗','派遣 物流 行程 維護','公聽會 預算 行政處分','課程 評量 教學 學分','病歷 護理 社工 個案','採訪 錄音 企劃 分鏡 編輯 製作','維修 保養 服務']
const lists=[[30,49,51,52,76,107,133],[36,71,121],[44,55,57,69,78],[41,91,86],[114,139],[72,62,11,120],[110,20],[124,87,31],[92,110],[56,50,42],[74,128,29],[20,90],[120,11],[34,43,37,48,19,9],[0,110],[135,84],[32,33,85],[73,61,34,96],[42,50,140,56],[0,55]]
const [industry,fields,terms,academic]=await Promise.all(['industry','sources','terms','academic'].map(x=>fetch('./'+x+'.json').then(r=>r.json())))
const misc={'戲劇與西洋戲劇':'伊菲革涅亞 奧利斯 歐里庇得斯 易卜生 契訶夫 皮藍德婁 荒謬劇 寫實主義 戲劇衝突 潛台詞','舞台設計與燈光':'鏡框式舞台 台口 視線 走位 吊桿 單點透視 燈位圖 色溫 調光 追蹤燈 Follow Spot DMX Cue','都市計畫':'都市更新 土地使用分區 建蔽率 容積率 都市設計 土地重劃','法律與公共政策':'行政處分 正當程序 比例原則 契約 當事人','語言與文學':'修辭 敘事觀點 意象 文本分析 互文性','社會工作':'個案管理 社會支持 督導 家系圖','餐飲旅宿':'前場 後場 訂房率 房務 餐飲成本','不分領域':'課程 作業 期中考 期末考 上課筆記 報告 分組討論 繳交期限 會議 決議 分工 待辦事項'}
const fieldName={...Object.fromEntries(Object.entries(academic.labels).map(([k,v])=>["m"+k,v])),...Object.fromEntries(fields.map(([n,k])=>[n,k])),...Object.fromEntries(Object.keys(misc).map(k=>[k,k]))}
function opts(el,pairs,v){el.replaceChildren(...pairs.map(([k,label])=>new Option(label,k)));if(v!=null&&[...el.options].some(o=>o.value===String(v)))el.value=v}
const roles=Object.keys(profiles), general='不分領域'
const courses=[general]
const labels={[general]:'一般／通識','戲劇與西洋戲劇':'戲劇與劇本','舞台設計與燈光':'舞台與燈光','74':'資訊科學'}
const areas={P:['法律與公共政策'],F:['都市計畫'],R:['社會工作'],I:['餐飲旅宿'],J:['語言與文學']}
const student=()=>['學生','大學生'].includes($('role').value)
const short=k=>labels[k]||fieldName[k].replace(/學術名詞$/,'').replace(/名詞-.*/,'')
opts($('role'),['大學生',...roles.filter(k=>k!=='大學生')].map(k=>[k,k==='創作者／劇場工作者'?'創作者':k]))
const defaults=['Q','Q','Q','N','N','C','R','P','L','G','S','I','T']
function sectors(v){
 let school=student(),def=defaults[roles.indexOf($('role').value)]
 $('sector').hidden=school;$('subject').textContent=school?'課程類別':'相關領域'
 opts($('industry'),[...new Set([def,...Object.keys(industry)])].map(k=>[k,industry[k].name]),v)
}
function preview(){$('outline').textContent=headings($('template').value).join('　·　')}
function select(v){
 const f=$('field').value
 let extra=({'m07313':['設計評圖','田野觀察'],'m04211':['法規研討'],'m04212':['法規研討'],'都市計畫':['設計評圖','田野觀察'],'法律與公共政策':['法規研討'],'34':['實驗紀錄'],'19':['實驗紀錄'],'43':['實驗紀錄']})[f]||[]
 let choices=student()?['大學講義','考前複習','小組討論',...extra,...(/^m0[567]/.test(f)?['實驗紀錄']:[])]:profiles[$('role').value]
 choices=[...choices,...templates.map(x=>x.key)];if(v&&!choices.includes(v))choices=[...choices,v]
 opts($('template'),choices.map(k=>[k,k==='大學講義'?'課堂講義':k]),v);preview()
}
function fieldsFor(v){
 const code=$('industry').value
 let keys=student()?[...courses]:[...(areas[code]||[]),...lists[code.charCodeAt(0)-65].map(String),general]
 if(v!=null&&Object.hasOwn(fieldName,v)&&!keys.includes(String(v)))keys.push(String(v))
 opts($('field'),keys.map(k=>[k,short(k)]),v)
}
sectors();fieldsFor()
const db=await new Promise((ok,no)=>{let r=indexedDB.open('echo-local-study-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('data');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})
clearAbandonedAudio(db)
function io(op,k,v){return new Promise((ok,no)=>{let t=db.transaction('data',op==='get'||op==='getAllKeys'?'readonly':'readwrite'),s=t.objectStore('data'),r=op==='put'?s.put(v,k):op==='getAllKeys'?s.getAllKeys():s[op](k);t.oncomplete=()=>ok(r.result);t.onabort=()=>no(t.error)})}
const get=k=>io('get',k),put=(k,v)=>io('put',k,v),keys=()=>io('getAllKeys')
let s,active=false,processing=0,pending=0,view=0,offset=0,finish=false,clipurl='',stream,ctx,processor,hold=[],samples=0,last=0,worker,queue=[],running=false,ocr,ocrChain=Promise.resolve(),clean=()=>{},rules=await get('rules')||[],building=false
let templates=await get('templates5')||[]
for(let item of templates)register(item.key,item.names)
select()
const tw=OpenCC.Converter({from:'cn',to:'tw'})
const controls=['title','role','industry','field','template','lang']
function read(){for(let k of controls)s[k]=$(k).value;focusField(scope(s));s.templateSections=s.template.startsWith('自訂 · ')?headings(s.template):null;s.draft=$('note').value}
let latestInput=''
function actionState(){
 if(!s||!$('nextStep'))return
 const area=$('nextStep'),btn=$('nextDo'),made=$('downloads').dataset.ready==='lesson'
 const task=lessonAction(s,{made,building,pending,processing,active,loading:latestInput})
 area.hidden=!task||task.key==='caption'||(!$('handout').hidden&&['generate','show'].includes(task.key))
 $('make').disabled=!!busy()
 $('make').textContent=building?'生成中…':made?'重新生成講義':'生成講義'
 if(!task){delete area.dataset.step;return}
 const label=latestInput||s.title||s.course||'本篇筆記'
 if($('nextName').textContent!==label)$('nextName').textContent=label
 $('nextName').title=label
 btn.textContent=task.label
 btn.disabled=task.key==='wait'
 area.dataset.step=task.key
}
function openLesson(){
 window.echoPanel(5)
 const target=$('downloads').querySelector('button')||$('make')
 target.focus({preventScroll:true})
}
function runNext(){
 if(busy())return say('請等候目前的操作完成。')
 const task=$('nextStep').dataset.step
 if(task==='show')return openLesson()
 if(task==='transcribe'){window.echoPanel(3);$('retryText').click();return}
 if(task==='caption')return say('請從「匯入檔案」加入字幕。')
 if(task==='verify'){
  const item=s.events.find(e=>e.img&&!usable(e)&&e.kind!=='授權配圖')
  view=0;render();window.echoPanel(4)
  if(item)document.getElementById('i'+item.id)?.querySelector('[data-edit]')?.click()
  return
 }
 if(task==='note'){window.echoPanel(1);$('note').focus();return}
 openLesson()
 build(false)
}

function invalidate(){
 for(const a of $('downloads').querySelectorAll('a'))if(a.href.startsWith('blob:'))URL.revokeObjectURL(a.href)
 $('downloads').replaceChildren()
 delete $('downloads').dataset.ready
 actionState()
}

async function recover(header,pcm,start){
 let r={...empty(),...header,id:id(),title:header.title+'（復原副本）',length:pcm.length/16000,failed:true}
 for(let j=0;j<pcm.length;j+=192000){
  let part=Int16Array.from(pcm.subarray(j,j+192000),x=>32767*Math.max(-1,Math.min(x,1)))
  await put(r.id+':'+r.parts++,part)
 }
 r.events.push({id:id(),kind:'復原提示',t:0,img:'',text:'本次備援保留的收音較長，請回聽確認。對應原始檔 '+clock(start)+' 起的本次錄音。手記與時間點留在原始檔。'})
 await persist(r);say('已另存較長的收音，請至檔案庫回聽復原副本。')
}
const reserve=safety({put,get,keys,recover,remove:k=>io('delete',k),ui:say})
// Reject stale tabs after a sync has replaced a document. Keep these markers
// separate from the ordinary revision, which changes on each local keystroke.
function persist(r,staged,signal){
 r.rev=id();r.updated=Date.now()
 const key='s'+r.id, snap={...r,events:r.events.slice()}
 return new Promise((ok,no)=>{
  const t=db.transaction('data','readwrite'),store=t.objectStore('data'),q=store.get('echo-mark:'+r.id)
  let stale=false
  const cancel=()=>{try{t.abort()}catch{}}
  signal?.addEventListener('abort',cancel,{once:true})
  const cleanup=()=>signal?.removeEventListener('abort',cancel)
  q.onsuccess=()=>{
   if(q.result!==snap.syncMark){stale=true;t.abort();return}
   // Import audio and the document together, or roll both back on storage failure.
   staged?.commit(store,r.id)
   store.put(snap,key)
  }
  t.oncomplete=()=>{cleanup();desk?.changed(r);ok(key)}
  t.onabort=()=>{cleanup();no(signal?.reason||(stale?Error('此篇已在其他分頁同步，請先備份本頁更動再重新開啟。'):t.error))}
 })
}
function save(){read();invalidate();return persist(s).catch(e=>say(e?.message?.includes('分頁')?e.message:'儲存失敗，請確認剩餘空間並立即備份。'))}
function empty(){return {tags:[],course:'',campus:'',id:id(),created:Date.now(),folder:'',events:[],parts:0,length:0,custom:'',job:'',updated:Date.now(),title:'',role:$('role').value,industry:$('industry').value,field:student()?general:$('field').value,template:['戲劇文本','舞台與燈光','排練筆記','劇場排練'].includes($('template').value)?(student()?'大學講義':'一般筆記'):$('template').value,lang:$('lang').value}}
async function load(a,progress){latestInput='';syncTools?.stop();media.clear();gain.reset();$('play').pause();noteTime=null;s=a;s.tags=tagsOf(s.tags);if(clipurl){URL.revokeObjectURL(clipurl);clipurl='';$('play').removeAttribute('src');$('play').load()}for(const k of ['course','campus'])s[k]=typeof s[k]==='string'?s[k].slice(0,200):'';focusField(scope(s));s.created??=s.updated;$('whoState').textContent='';$('rec').textContent=s.parts?'● 繼續錄音':'● 開始錄音';$('role').value=s.role;sectors(s.industry);fieldsFor(s.field);register(s.template,s.templateSections);select(s.template);for(let k of controls)$(k).value=s[k];if($('lang').selectedIndex<0)$('lang').value='';s.lang=$('lang').value;languages.hint();$('note').value=s.draft||'';view=0;offset=s.length;last=s.length;queue=[];finish=false;$('page').hidden=true;$('links').innerHTML='';$('time').textContent=clock(s.length);$('play').hidden=true;$('transport').hidden=true;invalidate();await school.activate();await speech.focus();render();if(s.parts)await replay(progress)}
const busy=()=>active||processing||pending||building
function guard(fn){return async()=>{if(busy())return say('請先結束錄音，並等候檔案與辨識處理完成。');return fn()}}
function at(){return active?offset+samples/16000:s.length||null}
function event(kind,text='',img='',t=at(),extra={}){let row={id:id(),t,kind,text,img,...extra};s.events.push(row);school.capture(row);if(kind==="手記"||kind==="重點")row.hits=match(text);save();if(kind==="手記"||kind==="重點")queueFit(s);render();return row}
const ordered=()=>[...s.events].sort((a,b)=>(a.t??-1)-(b.t??-1))
const school=study({data:{...academic,industry},terms,fields,fieldName,short,student,get,put,modal,doc:()=>s,blocked:()=>busy()||modelBusy(),tw,
 privateSite:false,official:null,
 original:d=>[...(d.custom||'').split(/[,、，\n]/),...(misc[d.field]||'').split(' '),...(student()?[]:hints[d.industry.charCodeAt(0)-65].split(' '))].map(t=>t.trim()).filter(Boolean),
 corrections:d=>rules.filter(r=>r.field===scope(d)).map(r=>r.to),
 selectField:d=>{
  Object.assign(s,d);fieldsFor(d.field);select(s.template);read();queueFit(s);school.activate();save().then(()=>speech.focus());render()
 },
 update:(changed=true)=>{
  if(!s)return
  const vocab=school.words()
  for(const e of s.events)e.hits=match(e.text,vocab)
  if(changed)save()
  render()
 }
})
const refreshTerms=force=>school.fetchTerms(force)
function match(t,vocab=school.words()){
 const low=t.toLowerCase()
 return vocab.filter(w=>low.includes(w.toLowerCase())).sort((a,b)=>b.length-a.length)
}

function learned(t){return rules.filter(r=>r.field===scope(s)&&t.includes(r.from)).sort((a,b)=>b.n-a.n)}
function priority(e){return e.star||e.kind==='重點'||/重要|記住|考試|作業|定義|因此|關鍵|結論|注意|必須|截止|remember|important/i.test(e.text)||e.hits?.length}
function modal(title,html){clean();clean=()=>{};$('dh').textContent=title;$('dbody').innerHTML=html;$('dialog').showModal()}
$('close').onclick=()=>$('dialog').close();$('dialog').onclose=()=>{if($('play').ontimeupdate){$('play').pause();$('play').ontimeupdate=null}clean();clean=()=>{}}
function link(el,name,b){let a=document.createElement('a');a.download=name;a.href=URL.createObjectURL(b);a.textContent=name;a.className='btn';el.append(a);return a}
function mapHTML(rows){let groups=new Map()
 for(let e of rows){if(!e.text&&!e.img)continue;let k=e.star?'★ 親自標記':e.hits?.[0]||e.kind;let a=groups.get(k)||[];a.push(e);groups.set(k,a)}
 return '<h3>'+txt(s.title||s.template)+'</h3><div class="map">'+[...groups].map(([k,a])=>'<div><strong>'+txt(k)+'</strong><br>'+a.map(e=>'<button data-jump="'+e.id+'">'+clock(e.t)+' '+txt((e.text||e.kind).slice(0,28))+'</button>').join(' ')+'</div>').join('')+'</div>'}
function render(){
 noteMeta?.redraw()
 desk?.refresh()
 actionState()
 showCast()
 let freq=new Map()
 for(let e of s.events)for(let w of e.hits||[])freq.set(w,(freq.get(w)||0)+1)
 let hot=[...freq].sort((a,b)=>b[1]-a[1]).slice(0,5)
 let chosen=s.events.filter(e=>e.star&&e.text).slice(-1)[0]
 $('focusline').textContent=(hot.length?'本堂用詞　'+hot.map(([w,n])=>w+' × '+n).join('　'):'')+(chosen?'　★ '+chosen.text.slice(0,70):'')
 $('focusline').hidden=!$('focusline').textContent
 $('count').textContent=s.events.length+' 筆';$('question').hidden=view!==3
 Array.from($('views').children).forEach((b,i)=>b.classList.toggle('active',view===i))
 let a=ordered(),pages=a.filter(e=>e.asset)
 $('cards').innerHTML=pages.map(e=>'<div class="asset" data-page="'+e.id+'">'+(e.img?'<img src="'+e.img+'"> ':'')+txt(e.label||e.kind)+'　'+txt(e.text.slice(0,45))+'</div>').join('')
 $('materialsHint').textContent=pages.length?'點選教材頁面，在時間軸標記目前進度。':'從「匯入檔案」加入教材或圖片。'
 $('flow').textContent=a.length?school.display(s)+' · '+a.length+' 筆紀錄':''
 if(view===2){$('feed').innerHTML=mapHTML(a);return}
 if(view===1){
  a=a.filter(e=>e.text?.trim())
  if(!a.length){$('feed').textContent='加入手記或逐字稿後，即可查看摘要。';return}
  let block=(name,rows)=>'<h3>'+txt(name)+'</h3>'+ (rows.map(e=>'<div class="item"><button data-play="'+e.id+'">'+clock(e.t)+'</button> '+txt(e.text.slice(0,460))+'</div>').join('')||'<p class="muted">不清楚</p>')
  const shown=new Set()
  $('feed').innerHTML=[['標記與重點',a.filter(priority)],...sections(s.template,a),['其他',a]].map(([k,rows])=>blockOnce(k,rows)).join('')
  function blockOnce(k,rows){
    const unique=rows.filter(e=>!shown.has(e.id)).slice(0,15)
    unique.forEach(e=>shown.add(e.id))
    return unique.length?block(k,unique):''
  }
  return
 }
 if(view===3){
 let q=$('ask').value.toLowerCase().trim(),parts=q.replace(/老師|提到|什麼|哪些|如何|為什麼|請問|多少|有沒有|[？?的了是嗎呢]/g,' ').split(/\s+/).filter(Boolean)
 a=a.filter(e=>parts.length&&parts.every(p=>e.text.toLowerCase().includes(p)))
 }
 $('feed').innerHTML=a.reverse().map(e=>'<div class="item '+(e.star?'star':'')+'" id="i'+e.id+'"><div class="row"><button data-play="'+e.id+'">'+clock(e.t)+'</button><span class="tag">'+txt(e.task?(e.done?'待辦 · 已完成':'待辦 · 未完成'):e.label||e.kind)+txt(e.ocr?' · '+e.ocr:'')+txt(e.spoken?.length&&Array.isArray(e.spoken)?' · '+e.spoken.map(langName).join('、'):'')+'</span><span class="grow"></span><button data-star="'+e.id+'">'+(e.star?'★':'☆')+'</button><button data-edit="'+e.id+'">編輯</button></div>'+ (e.img?'<img loading="lazy" src="'+e.img+'">':'')+txt(e.text)+(e.hits?.length?'<br><small>術語　'+txt(e.hits.slice(0,6).join('、'))+'</small>':'')+(e.kind==='錄音初稿'&&learned(e.text).length?'<br><small>學習建議　'+txt(learned(e.text).map(r=>r.from+' → '+r.to).join('、'))+'</small>':'')+'</div>').join('')||'<p class="muted">'+(view===3?'不清楚':view===1?'尚無可核對的重點。標記重要時刻或記下老師的原話。':'第一筆筆記、錄音片段或投影片會出現在這裡。')+'</p>'
}
for(let k of controls)$(k).onchange=()=>{
 if(k==='lang'){
  if(active||pending||processing){$('lang').value=s.lang;return say('請等本次錄音和辨識結束再更改語言。')}
  if($('lang').value==='nan'&&!languages.consent())$('lang').value=s.lang==='nan'?'':s.lang
  languages.hint()
  delete $('engine').dataset.err
  updateEngine()
 }
 const change=['role','industry','field'].includes(k)
 if(k==='role')sectors()
 if(k==='role'||k==='industry'){fieldsFor();s.job=''}
 if(change){s.course='';s.campus='';s.subjectOrigin=k==='field'?'manual':'';select()}
 preview();read()
 if(change){queueFit(s);school.activate()}
 save().then(()=>{if(change||k==='lang')speech.focus()});render()
}
$('note').oninput=()=>{if(active)noteTime=$('note').value?(noteTime??at()):null;save()}
$('views').onclick=e=>{if(e.target.tagName==='BUTTON'){view=[...$('views').children].indexOf(e.target);render()}}
$('search').onclick=render;$('ask').onkeydown=e=>{if(e.key==='Enter')render()}
$('feed').onclick=e=>{
 let b=e.target.closest('button');if(!b)return
 let [act,key]=Object.entries(b.dataset)[0],r=s.events.find(x=>x.id===key);if(!r)return
 if(act==='jump'){view=0;render();$('i'+key).scrollIntoView({block:'center'});return}
 if(act==='play'){ $('play').ontimeupdate=null;if(active||!s.parts||r.t==null)return say('這筆目前沒有可播放的錄音。');$('play').currentTime=r.t;$('play').play();return}
 if(act==='star'){r.star=!r.star;save();queueFit(s);render();return}
 modal('核對與修正','<textarea id="edit" rows="5"></textarea><div class="row"><button id="apply" class="primary">儲存修正</button><button id="undo">回到原稿</button><button id="forget">刪除這筆</button></div><hr><small>選填一組要記住的錯詞。僅在此領域推薦，絕不擅改原稿。</small><input id="wrong" placeholder="誤聽的詞"><input id="correct" placeholder="正確的詞"><button id="teach">確認學習</button><p id="feedback"></p>')
 if(r.img){
  const orig=document.createElement('img')
  orig.src=r.img;orig.className='preview';orig.alt='原始圖片'
  $('edit').before(orig)
  $('apply').textContent='核對並儲存'
 }
 $('edit').value=r.text
 $('undo').onclick=()=>$('edit').value=r.original??r.text
 $('apply').onclick=()=>{r.original??=r.text;r.text=$('edit').value;if(r.text.trim()){r.unknown=false;delete r.ocr}school.capture(r);r.hits=match(r.text);const d=s;save().then(()=>speech.review(d,r));queueFit(s);render();$('dialog').close()}
 $('forget').onclick=()=>{if(confirm('刪除這筆紀錄和附圖？')){s.events=s.events.filter(x=>x!==r);save().then(()=>speech.focus());queueFit(s);render();$('dialog').close()}}
 $('teach').onclick=()=>{let from=$('wrong').value.trim(),to=$('correct').value.trim();if(!from||!to||from===to||!(r.original??r.text).includes(from))return $('feedback').textContent='請填入原稿中實際出現的錯詞與正確用字。'
 let v=rules.find(x=>x.field===scope(s)&&x.from===from&&x.to===to);if(v)v.n++;else rules.push({field:scope(s),from,to,n:1});put('rules',rules);school.refresh();$('feedback').textContent='已學習，請確認修正稿再儲存。';$('edit').value=$('edit').value.replaceAll(from,to);render()}
}
$('cards').onclick=e=>{let b=e.target.closest('[data-page]');if(!b)return;let p=s.events.find(x=>x.id===b.dataset.page);$('page').hidden=false;$('page').textContent=p.label;event('教材定位',p.label,'',at(),{ref:p.id})}
$('dictionary').onclick=()=>{
 school.dictionary()
 let learnedList=()=>{$('learn').innerHTML=rules.map((x,i)=>x.field===scope(s)?'<button data-idx="'+i+'">'+txt(x.from+' → '+x.to)+' × '+x.n+'　移除</button>':'').join('')}
 learnedList();$('learn').onclick=e=>{if(e.target.dataset.idx!=null){rules.splice(+e.target.dataset.idx,1);put('rules',rules);learnedList();school.refresh()}}
}
function writeNote(star=false){let val=$('note').value.trim();if(!val&&!star)return;$('note').value='';event(star?'重點':'手記',val||'此刻已標記，請回聽原音。','',noteTime??at(),{star,hits:match(val)});say('已記下 '+clock(noteTime??at()));noteTime=null}
$('add').onclick=()=>writeNote();$('flag').onclick=()=>writeNote(true)
function batchDone(){actionState();if(finish&&!busy()&&!queue.length){finish=false;noteMeta.finished();if($('auto').checked&&s.events.some(usable))build(false);else if(s.parts&&!s.events.some(usable))say('已保留原音。按「執行轉寫」或匯入字幕。');else say('整理完成，請檢查初稿。')}}
function updateEngine(){
 actionState()
 $('engine').textContent=$('engine').dataset.err||'裝置端初稿 · 待處理 '+pending+' 段 · 點選時間回聽。專名在初稿後標出，Windows 精轉另會加入提示詞。'
}
async function work(){
 if(running||!queue.length)return
 speech.interrupt()
 let job=queue.shift();running=true
 const weights=job.baseOnly||useTurbo()||['mix','nan','yue'].includes(s.lang)?null:speech.current(s)
 if(worker&&weights!==voiceVersion)releaseVoice()
 voiceVersion=weights
 function settle(text,error,languagesUsed=[]){
  if(error&&weights){
   releaseVoice();running=false;queue.unshift({...job,baseOnly:true});work();return
  }
  if(!job.warm){
   const detected=[...new Set(languagesUsed)]
   let t=text&&(detected.includes('zh')||detected.includes('nan'))?tw(text):text||''
   if(job.retry)job.resolve({text:t,detected,error})
   else{
   let row=event('錄音初稿',t||'不清楚（無法辨識或無語音，請回聽）','',job.t,{end:job.end,hits:match(t),unknown:!t,detected:detected.length===1?detected[0]:'',spoken:detected})
   if(t)say((priority(row)?'可能的重點 · ':'初稿 · ')+t.slice(0,140))
  }}else if(!error)say('語音模型就緒。')
  if(error){$('engine').dataset.err=String(error);say('辨識未完成，保留錄音。'+error);$('asr').checked=false;pending-=queue.length;queue=[];worker?.terminate();worker=null;s.failed=true;save()}
  running=false;pending--;updateEngine();work();batchDone()
 }
 try{
  // Queue references for long imports, keeping only the current float buffer in memory.
  if(job.audioKey&&!job.pcm){
   const stored=await get(job.audioKey)
   if(!stored)throw Error('找不到音軌，請重新匯入。')
   job.pcm=gain.prepare(Float32Array.from(stored,x=>x/32768))
  }
  worker??=new Worker('./voice.js',{type:'module'})
  worker.onerror=e=>settle('',e.message||'無法啟動語音引擎')
  worker.onmessage=e=>settle(e.data.text,e.data.error,e.data.languages)
  worker.postMessage({pcm:job.pcm,lang:s.lang,weights,turbo:useTurbo(),allowTai:s.lang==='nan'&&languages.granted()})
 }catch(e){settle('',e.message)}
}
function enqueue(j){if(j.pcm)j.pcm=gain.prepare(j.pcm);queue.push(j);pending++;updateEngine();work()}
$('warm').onclick=guard(()=>{if(!languages.consent())return;delete $('engine').dataset.err;say(s.lang==='nan'?'正在檢查台語助手…':useTurbo()?'正在檢查多語助手…':'正在載入裝置端模型…');enqueue({warm:true})})
let chunk=[],n=0,wake,energy=Array(92).fill(0)
function drawWave(level=0){energy.push(level);energy.shift();let c=$('wave').getContext('2d');c.clearRect(0,0,720,108);energy.forEach((x,i)=>{let h=active?Math.max(4,Math.min(x*300,102)):5+Math.abs(Math.sin(i*.49)*Math.cos(i*.132))*49;c.fillStyle=active?'#a1dccc':'#8bb7b8';c.fillRect(i*8,54-h/2,4,h)})}
drawWave()
function flush(){
 if(!n)return
 let pcm=new Float32Array(n),j=0;for(let a of chunk){pcm.set(a,j);j+=a.length}
 let begin=offset+(samples-n)/16000
 let idx=s.parts++,key=s.id+':'+idx
 s.length=offset+samples/16000;chunk=[];n=0
 let int16=Int16Array.from(pcm,x=>Math.max(-1,Math.min(x,1))*32767)
 put(key,int16).catch(()=>{s.failed=true;say('空間不足，錄音區塊未寫入，請立刻停止並備份。')})
 save()
 if($('asr').checked&&(s.lang!=='nan'||languages.granted()))enqueue({pcm,t:begin,end:s.length})
}
function accept(a){chunk.push(a);n+=a.length;samples+=a.length;if(n>=192000)flush();$('time').textContent=clock(offset+samples/16000)}
function checkTai(){if($('asr').checked&&!languages.consent()){$('asr').checked=false;say('保留錄音，已關閉台語轉寫。')}}
async function begin(){
 checkTai()
 speech.interrupt()
 if(modelBusy()||processing||pending||building)return say('請等候前一項處理結束。')
 try{
 ctx=new AudioContext({sampleRate:16000});await ctx.resume()
 stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:false,noiseSuppression:true}})
 offset=s.length;samples=0;active=true;reserve.begin(stream,s)
 let src=ctx.createMediaStreamSource(stream)
 processor=ctx.createScriptProcessor(4096,1,1)
 processor.onaudioprocess=e=>{if(!active||paused)return;let a=e.inputBuffer.getChannelData(0).slice();drawWave(gain.level(a));accept(a)}
 src.connect(processor);processor.connect(ctx.destination)
 actionState();openStudio();$('rec').textContent='回到錄音';gain.recording();$('play').pause()
 stream.getAudioTracks()[0].onmute=()=>{if(active&&!paused){s.failed=true;event('收音異常','麥克風暫時無聲，請確認權限與音源。','',at(),{star:true});say('收音中斷，請檢查麥克風。')}}
 stream.getAudioTracks()[0].onunmute=()=>{if(active&&!paused)say('麥克風已恢復，請回聽中斷前後的錄音。')}
 stream.getAudioTracks()[0].onended=()=>{if(active){$('dialog').close();s.failed=true;stop();alert('麥克風中斷，請確認音檔。')}}
 ctx.onstatechange=()=>{if(active&&!paused&&ctx.state!=='running')say('錄音暫停或中斷，請保持螢幕開啟，確認音量波形。')}
 try{wake=await navigator.wakeLock.request('screen')}catch{}
 say('請保持螢幕開啟，避免切換 App。')
 }catch(e){active=false;stream?.getTracks().forEach(t=>t.stop());ctx?.close();say('錄音無法開始，請檢查瀏覽器麥克風權限。'+e.message)}
}
async function audio(progress){
 const d=s,blocks=[]
 for(let i=0;i<d.parts;i+=12){
  const batch=await Promise.all(Array.from({length:Math.min(12,d.parts-i)},(_,j)=>get(d.id+':'+(i+j))))
  if(batch.some(b=>!b))throw Error('遺失音訊區塊 '+(i+batch.findIndex(b=>!b)))
  blocks.push(new Blob(batch))
  progress?.('正在準備回聽 '+Math.round((i+batch.length)/d.parts*100)+'%')
 }
 return wav(blocks)
}
async function replay(progress){const d=s;let b=await audio(progress);if(d!==s)return;$('links').innerHTML='';if(clipurl)URL.revokeObjectURL(clipurl);clipurl=link($('links'),'原音.wav',b).href;$('play').src=clipurl;$('play').hidden=false;$('transport').hidden=false;$('play').playbackRate=Number($('rate').value);gain.attach(b,clipurl)}
async function stop(){
 if($('note').value.trim())writeNote()
 reserve.end(at());active=false;closeStudio();window.echoPanel(4);processor.disconnect();stream.getTracks().forEach(t=>t.stop());ctx.close();wake?.release()
 flush();$('rec').textContent='● 繼續錄音';$('lamp').textContent='已停止';say('錄音結束，正在整理筆記及逐字稿…')
 await save();await replay();finish=true;batchDone()
}
let paused=false,noteTime=null,positions=[]
function moveTo(k,to){let el=$(k);positions.push([el,el.parentNode,el.nextSibling]);$(to).append(el)}
function openStudio(){
 if(!$('studio').hidden)return
 $('studio').hidden=false;document.querySelector('main').inert=true;document.body.style.overflow='hidden'
 $('session').textContent=s.title||s.template
 for(const k of ['lamp','time','wave'])moveTo(k,'meter')
 moveTo('status','notice');moveTo('note','entry');moveTo('feed','log')
 view=0;render();$('composer').classList.remove('writing');$('pause').focus()
}
function closeStudio(){
 desk?.refresh()
 for(let [el,p,b] of positions.reverse())p.insertBefore(el,b)
 positions=[];$('studio').hidden=true;document.querySelector('main').inert=false;document.body.style.overflow=''
 if(!active){paused=false;$('pause').textContent='暫停';$('studio').classList.remove('paused')}
}
$('mini').onclick=closeStudio
$('rec').onclick=async()=>{if(active)return openStudio();$('rec').disabled=true;try{await begin()}finally{$('rec').disabled=false}}
$('pause').onclick=async()=>{
 if(!active)return
 if(paused){try{await ctx.resume()}catch{return say('請檢查麥克風權限。')}}
 paused=!paused;reserve.pause(paused)
 stream.getAudioTracks()[0].enabled=!paused
 $('pause').textContent=paused?'繼續':'暫停'
 $('lamp').textContent=paused?'已暫停':'錄音中';$('studio').classList.toggle('paused',paused)
 say(paused?'計時已停止，仍可新增筆記。':'已繼續錄音，請保持螢幕開啟。')
}
$('finish').onclick=()=>{if(active&&confirm('結束並儲存這段錄音？'))stop()}
$('highlight').onclick=()=>{let t=at();event('重點','請回聽這個時間點。','',t,{star:true});say('已標記 '+clock(t));$('feed').scrollTop=0}
$('shoot').onclick=()=>$('camera').click()
$('sketch').onclick=()=>$('draw').click()
$('memo').onclick=()=>{$('composer').classList.add('writing');$('note').focus()}
$('fold').onclick=()=>{$('composer').classList.remove('writing');$('note').blur()}
$('commit').onclick=()=>{if(!$('note').value.trim())return;$('add').click();$('fold').click();$('feed').scrollTop=0}
window.addEventListener('beforeunload',e=>{if(active){e.preventDefault();e.returnValue=''}})
document.addEventListener('visibilitychange',async()=>{
 if(!active)return
 const lost=reserve.visibility(at(),paused)
 if(document.hidden){flush();return}
 if(lost){s.failed=true;event('收音異常','可能缺少約 '+lost+' 秒，請核對本機備援。','',at(),{star:true})}
 try{wake=await navigator.wakeLock.request('screen')}catch{}
 if(!paused&&ctx.state!=='running')ctx.resume().catch(()=>say('請檢查收音。'))
 if(!paused&&lost)say('畫面曾離開，請回聽確認有無中斷。')
})

async function importMedia(file,append,signal,progress){
 if(file.size>220*1024*1024&&!confirm('音軌每小時約需 115 MB 儲存空間。確定要匯入這個大檔案？'))return
 const staged=stageAudio({put,db,progress})
 let committed=false
 processing++;actionState()
 try{
  const target=s
  const length=await decodeMedia(file,signal,(seconds,message)=>{
   progress(message||'已讀取音軌 '+clock(seconds))
  },staged.write)
  checkAbort(signal)
  if(s!==target)throw Error('筆記已切換，請重新匯入。')
  read()
  const separate=s.parts||(!append&&(s.events.length||s.draft))
  if(separate&&!await save())throw Error('無法儲存目前筆記，已取消匯入。')
  checkAbort(signal)
  const next=separate?empty():{...s}
  next.title||=file.name.replace(/\.[^.]+$/,'')
  next.parts=staged.count
  next.length=length/16000
  progress('正在儲存…')
  await persist(next,staged,signal)
  committed=true
  progress('已儲存，正在準備回聽…',true)
  await load(next,progress)
  latestInput=file.name
  const video=media.show(file)
  window.echoPanel(3)
  if(!next.parts){say('影片沒有音軌。可從「匯入檔案」加入 SRT 或 VTT 字幕。');return}
  checkTai()
  if($('asr').checked&&(s.lang!=='nan'||languages.granted())){
   for(let i=0;i<s.parts;i++)enqueue({audioKey:s.id+':'+i,t:i*12,end:Math.min(s.length,(i+1)*12)})
  }
  finish=true
  say(video?'影片音軌已匯入，可回聽或加入字幕。':'音檔已匯入，可回聽。')
 }catch(e){
  if(committed){say('音檔已儲存。回聽載入失敗，請從檔案庫重新開啟。');return}
  if(signal.aborted)checkAbort(signal)
  if(e?.name==='QuotaExceededError')throw Error('裝置空間不足，未匯入音軌。請清出空間後再試。')
  throw e||Error('音軌未能儲存，請檢查裝置空間。')
 }finally{
  if(!committed)await staged.discard().catch(()=>{})
  processing--;batchDone();render()
 }
}

function jpg(canvas){return canvas.toDataURL('image/jpeg',.86)}
function capture(img,w,h){let c=document.createElement('canvas'),k=Math.min(1,1600/Math.max(w,h));c.width=w*k;c.height=h*k;let g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,c.width,c.height);g.drawImage(img,0,0,c.width,c.height);return jpg(c)}
function page(label,img,text,t,kind='教材',check=false){
 let row=event(kind,text,img,t,{asset:true,label,hits:match(text)})
 if(check&&img&&$('ocr').checked){
 processing++;row.ocr='待辨識';ocrChain=ocrChain.then(async()=>{
 try{
 ocr??=await Tesseract.createWorker(['chi_tra','eng'],1,{workerPath:new URL('worker.min.js',location.href).href,langPath:new URL('./',location.href).href,corePath:new URL('tesseract-core-lstm.wasm.js',location.href).href,gzip:false,workerBlobURL:false})
 let data=(await ocr.recognize(img)).data.text.trim()
 row.ocr=data?'OCR 待核':'不清楚，請查原圖';if(data){row.text+=(row.text?'\n':'')+data;row.hits=match(row.text)}
 }catch(e){row.ocr='OCR 未完成，請查原圖';say(row.ocr)}finally{processing--;save();render();batchDone()}
 })
 }
}
$('draw').onclick=()=>{
 let t=at();modal('手繪 · '+clock(t),'<canvas id="pad" width="1200" height="800"></canvas><div class="row"><input type="color" id="color" value="#163b41" style="width:64px;height:42px"><button id="erase">清空</button><button class="primary" id="keep">加入手記</button></div>')
 let c=$('pad'),g=c.getContext('2d'),down=false
 $('erase').onclick=()=>{g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height)};$('erase').click()
 function point(e){let b=c.getBoundingClientRect();return [(e.clientX-b.left)*c.width/b.width,(e.clientY-b.top)*c.height/b.height]}
 c.onpointerdown=e=>{down=true;c.setPointerCapture(e.pointerId);g.strokeStyle=$('color').value;g.lineWidth=5;g.lineCap='round';g.beginPath();g.moveTo(...point(e))}
 c.onpointermove=e=>{if(down){g.lineTo(...point(e));g.stroke()}}
 c.onpointerup=c.onpointercancel=()=>down=false
 $('keep').onclick=()=>{page('手繪 '+clock(t),jpg(c),'',t,'手繪');$('dialog').close()}
}
$('camera').onclick=async()=>{
 try{let cam=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment',width:{ideal:1920}}})
 modal('拍攝板書','<video id="cam" playsinline autoplay muted></video><button id="snap">拍下並加入</button>')
 clean=()=>cam.getTracks().forEach(t=>t.stop());let v=$('cam');v.srcObject=cam
 $('snap').onclick=()=>{if(!v.videoWidth||!cam.active)return;page('板書 '+clock(at()),capture(v,v.videoWidth,v.videoHeight),'',at(),'板書',true);$('dialog').close()}
 }catch(e){say('無法開啟相機，可改用圖片匯入。')}
}
async function ingest(f,t){
 let name=f.name
 if(f.type.startsWith('image/')||/\.(png|jpe?g|webp|bmp|gif|heic|avif)$/i.test(name)){
 let im=new Image(),url=URL.createObjectURL(f);im.src=url;try{await im.decode();page(name,capture(im,im.naturalWidth,im.naturalHeight),'',t,'相片',true)}finally{URL.revokeObjectURL(url)}
 }else if(/\.pdf$/i.test(name)){
 const {readPdf}=await import('./pdf-compat.mjs')
 await readPdf(f,(i,n,canvas,text)=>page(name+' · '+i+'/'+n,jpg(canvas),text,t,'PDF',!text))
 }else if(/\.(pptx|docx)$/i.test(name)){
 let bytes=new Uint8Array(await f.arrayBuffer()),total=0,files=unzipSync(bytes,{filter:x=>{total+=x.originalSize;if(total>300000000)throw Error('文件解壓後過大');return /^(ppt\/slides\/|ppt\/media\/|word\/document.xml|word\/media\/)/.test(x.name)}})
 let xml=k=>new DOMParser().parseFromString(strFromU8(files[k]),'application/xml')
 let list=Object.keys(files).filter(k=>/^ppt\/slides\/slide\d+.xml$|^word\/document.xml$/.test(k)).sort((a,b)=>a.localeCompare(b,'en',{numeric:true}))
 for(let [i,k] of list.entries()){
 let text=[...xml(k).getElementsByTagNameNS('*','p')].map(el=>[...el.getElementsByTagNameNS('*','t')].map(t=>t.textContent).join('')).filter(Boolean).join('\n')
 let tag=name+' · '+(i+1)+'/'+list.length
 page(tag,'',text||'不清楚，這頁沒有可讀文字。',t,'教材文字')
 let rel=k.replace('slides/','slides/_rels/')+'.rels'
 if(files[rel])for(let node of xml(rel).getElementsByTagNameNS('*','Relationship')){
 let media='ppt/'+(node.getAttribute('Target')||'').replace('../','')
 if(files[media]&&/\.(png|jpg|jpeg)$/i.test(media))await ingest(new File([files[media]],tag+' 附圖',{type:'image/'+(media.endsWith('png')?'png':'jpeg')}),t)
 }
 }say('已匯入文件文字。特效、排版、公式和圖表可能遺漏，請另附 PDF 保留版面。')
 }else if(/\.txt$/i.test(name))page(name,'',await f.text(),t)
 else throw Error('請使用 PDF、PPTX、DOCX、TXT 或可讀的圖片。')
}
async function addMaterials(files){
 if(building)throw Error('正在生成講義，請完成後再匯入。')
 latestInput=files[0].name+(files.length>1?' 等 '+files.length+' 份':'')
 const t=at()
 processing++;actionState()
 let failed=0
 try{
   for(const f of files)try{await ingest(f,t)}catch(e){
     failed++;event('未讀取',f.name+' · '+e.message,'',t)
   }
   if(!active)window.echoPanel(failed?4:2)
   if(failed)say(failed+' 個檔案未讀取，請查看時間軸。')
   else if(!files.some(f=>/\.(pptx|docx)$/i.test(f.name)))say('已加入 '+files.length+' 個檔案。')
 }finally{processing--;batchDone()}
}
$('photo').onchange=async e=>{
 const files=[...e.target.files];e.target.value=''
 if(files.length)await addMaterials(files)
}
function stats(){return {match,priority,ordered,clock,learned}}
async function build(review){
 if(busy())return say('正在錄音、辨識或整理中，請稍候。')
 if($('note').value.trim())writeNote()
 if(!s.events.length&&!s.parts)return say('還沒有可整理的內容。')
 building=true;let snap=structuredClone(s)
 try{say('正在繪製圖解並產生 Word、HTML、PDF…');invalidate()
 let base=review?'考前複習':'詳細講義'
 await publish(snap,review,stats(),(ext,b)=>{
  const a=link($('downloads'),base+'.'+ext,b)
  a.textContent=ext==='docx'?'Word':ext.toUpperCase()
  if(ext==='html'){
   const view=document.createElement('button');view.textContent='預覽圖解';view.className='primary'
   view.onclick=async()=>{
    const html=await b.text()
    modal('圖解講義','<iframe id="bookFrame" title="圖解講義預覽" sandbox="" style="display:block;width:100%;height:calc(var(--usable,100dvh) - 130px);border:none"></iframe>')
    const theme=document.documentElement.dataset.theme
    const css=theme==='dark'?'body{background:#212c34;color:#e2e9e8}h2,h3,a{color:#a5dcd4}img+p{color:#b0c2c6}button{background:#2d4a50;color:#a5dcd4}':'body{background:#fcfbf7;color:#263942}'
    $('bookFrame').srcdoc=html.replace('</style>','@media screen{'+css+'}</style>').replace(/<aside>[\s\S]*?<\/aside>/,'').replace(/<script>[\s\S]*?<\/script>/,'').replace(/ onclick="[^"]*"/g,'')
   }
   $('downloads').prepend(view)
  }
 })
 $('downloads').dataset.ready=review?'review':'lesson'
 say('三種格式已備妥，請點選儲存。'+(snap.failed?'曾有中斷或未完成段落，請核對原音。':'請檢查辨識和原文是否一致。'))
 }catch(e){say('未完全匯出，請備份後重試。'+e.message)}finally{building=false;actionState()}
}
$('make').onclick=()=>{
 if(!s.events.some(usable)&&!$('note').value.trim()&&lessonAction(s,{loading:latestInput})&&['transcribe','verify','caption'].includes($('nextStep').dataset.step))return runNext()
 openLesson();build(false)
}
$('review').onclick=()=>{openLesson();build(true)}
$('notesPanel').onclick=guard(async()=>{
 if($('note').value.trim())return say('請先將輸入中的文字加入筆記，再整理本篇。')
 const current=s
 try{
  const [{notesPanel},skills]=await Promise.all([import('./notes-panel.mjs'),get('commands5')])
  if(current!==s||busy()||$('dialog').open)return
  read()
  if(!s.events.length)return say('請先新增手記或逐字稿。')
  modal('筆記、期限與信件','<div id="reviewedNotes"></div>')
  const audio=$('play')
  let lastJump=null
  const jump=s.parts&&audio.src?(t)=>{
   if(!audio.paused&&lastJump===t){audio.pause();return}
   lastJump=t;audio.currentTime=t;return audio.play()
  }:null
  const dispose=notesPanel($('reviewedNotes'),s,jump,{templates,skills})
  clean=()=>{if(jump)audio.pause();dispose()}
 }catch(err){if($('reviewedNotes'))$('dialog').close();say('無法整理，原始紀錄仍保留。'+err.message)}
})
$('new').onclick=guard(async()=>{await save();await load(empty());window.echoPanel(0);$('rec').textContent='● 開始錄音';say('已建立新筆記。可直接開始錄音。')})
async function bundle(){read();let files={'lesson.json':strToU8(JSON.stringify(s))};if(s.parts)files['audio.wav']=new Uint8Array(await (await audio()).arrayBuffer());return zipSync(files,{level:0})}
async function restore(b){
 let total=0
 let data=unzipSync(b,{filter:x=>{total+=x.originalSize;if(total>850000000)throw Error('備份太大');return ['lesson.json','audio.wav'].includes(x.name)}})
 let a=JSON.parse(strFromU8(data['lesson.json']))
 if(!Object.hasOwn(profiles,a.role)||!Object.hasOwn(industry,a.industry)||!Object.hasOwn(fieldName,a.field)||!Array.isArray(a.events)||a.events.some(e=>!/^[-a-f0-9]{36}$/.test(e.id)||typeof e.text!=='string'||(e.img&&!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(e.img))))throw Error('無效的 Echo 備份')
 a.id=id();delete a.syncMark;a.parts=0;for(let x of a.events){if(x.t!=null&&!Number.isFinite(x.t))throw Error('時間碼不正確');x.hits=Array.isArray(x.hits)?x.hits.filter(k=>typeof k==='string'):[]}
 if(data['audio.wav']){
 let pcm=new Int16Array(data['audio.wav'].slice(44).buffer)
 for(let i=0;i<pcm.length;i+=192000)await put(a.id+':'+a.parts++,pcm.slice(i,i+192000))
 }
 if(!await save())throw Error('目前筆記無法儲存。')
 await load(a);window.echoPanel(4);if(!await save())throw Error('副本無法儲存，請確認裝置空間。')
 $('dialog').close();say('已另存復原的筆記。')
}
const day=r=>{let d=new Date(r.created||r.updated);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
const filename=r=>r.title||r.template+' '+new Date(r.created||r.updated).toLocaleTimeString('zh-TW',{hour12:false})
$('history').onclick=guard(async()=>{
 if($('title').value!==s.title)await save()
 let a=(await Promise.all((await keys()).filter(k=>k.startsWith('s')&&k.length===37).map(get))).filter(x=>x&&(x.parts||x.events.length||x.title||x.draft||tagsOf(x.tags).length))
 let folders=[...new Set([...(await get('folders')||[]),...a.map(x=>x.folder).filter(Boolean)])]
 modal('檔案庫','<div id="chat" hidden></div><div id="libraryBody"><div class="row"><button id="openChat" hidden>問 AI</button><button id="folderAdd">＋ 資料夾</button></div><p></p><input id="findFile" type="search" placeholder="搜尋檔名、科目、標籤或內容"><div class="row strip"><input type="date" class="grow" id="onDay" aria-label="錄音日期"><select id="byType" aria-label="種類"></select><select id="byFolder" aria-label="資料夾"></select></div><details hidden><summary>資料庫助手</summary><small>輸入「新增資料夾 課堂筆記」、「新增筆記 週五交作業」或「查詢 會議決議」。按「推薦分類」會用裝置內模型分析目前這份筆記。</small><input id="cmd" placeholder="查詢 期末作業"><button id="runCmd">執行</button> <button id="classifyFile">推薦分類</button><p id="answer"></p></details><div class="row"><button id="allFiles" class="primary">我的檔案</button><button id="trashFiles">垃圾桶</button></div><div id="shelf"></div></div>')
 $('openChat').onclick=async()=>{
  $('chat').hidden=false;$('libraryBody').hidden=true;$('dh').textContent='Echo 助理'
  clean=await chat({terms,docs:a.filter(x=>!x.trash),current:s,get,put,filename,clock,learn:()=>refreshTerms(true),
    template:async(key,names)=>{templates=templates.filter(t=>t.key!==key);templates.push({key,names});register(key,names);await put('templates5',templates);select(key);await save();render()},
    open:async(r,e)=>{await load(r);$('dialog').close();window.echoPanel(4);$('i'+e.id)?.scrollIntoView({block:'center'});if(s.parts&&e.t!=null)$('play').currentTime=e.t},
    addNote:async text=>{let r=empty();r.title=text.slice(0,30);r.events.push({id:id(),text,kind:'手記',t:null,img:''});await persist(r);queueFit(r);a.push(r);show()},
    folder:addFolder,close:()=>{clean();clean=()=>{};$('dh').textContent='檔案庫';$('chat').hidden=true;$('libraryBody').hidden=false;show()}})
 }
 let trash=false
 $('trashFiles').onclick=()=>{trash=true;show()}
 $('allFiles').onclick=()=>{trash=false;show()}
 const choices=()=>folders.map(f=>[f,f])
 const refresh=()=>opts($('byFolder'),[['','所有資料夾'],[':none','未分類'],...choices()])
 refresh();opts($('byType'),[['','所有種類'],...[...new Set(a.map(r=>r.template))].map(x=>[x,x])])
 async function addFolder(f){f=f?.trim();if(!f||f===':none')return;if(!folders.includes(f)){folders.push(f);await put('folders',folders)}refresh();show();$('answer').textContent='已建立 '+f}
 $('folderAdd').onclick=()=>addFolder(prompt('資料夾名稱'))
 $('classifyFile').onclick=()=>{$('dialog').close();$('recommend').click()}
 $('runCmd').onclick=async()=>{
 let input=$('cmd').value.trim(),match=input.match(/^新增(資料夾|筆記)\s*(.+)$/)
 if(match){
 if(match[1]==='資料夾')return addFolder(match[2])
 if(!confirm('新增獨立筆記「'+match[2]+'」？'))return
 let r=empty();r.title=match[2].slice(0,32);r.folder=folders.includes($('byFolder').value)?$('byFolder').value:''
 r.events.push({id:id(),text:match[2],kind:'手記',img:'',t:null})
 await persist(r);queueFit(r);a.push(r);$('answer').textContent='已新增 '+r.title;$('byType').value='';$('onDay').value='';$('findFile').value='';show();return
 }
 let q=input.replace(/^查詢\s*/,'').trim(),out=[]
 if(q)for(let r of a.filter(x=>!x.trash))for(let e of r.events)if(e.text.toLowerCase().includes(q.toLowerCase()))out.push(filename(r)+' · '+clock(e.t)+'　'+e.text.slice(0,180))
 $('answer').textContent=out.slice(0,6).join('\n')||'不清楚'
 }
 function show(){
 let d='',q=$('findFile').value.toLowerCase(),f=$('byFolder').value
 $('allFiles').classList.toggle('primary',!trash);$('trashFiles').classList.toggle('primary',trash)
 $('shelf').innerHTML=a.filter(r=>!!r.trash===trash&&(!f||(r.folder||':none')===f)&&(!$('onDay').value||day(r)===$('onDay').value)&&(!$('byType').value||r.template===$('byType').value)&&(fileMatch(r,q,filename(r),fieldName))).sort((x,y)=>(y.created||y.updated)-(x.created||x.updated)).map(r=>{
 let h=d===day(r)?'':'<h3>'+day(r)+'</h3>';d=day(r)
 return h+'<div class="item"><button data-open="'+r.id+'">'+txt(filename(r))+'　'+clock(r.length)+'</button><small>'+txt(r.template)+' · '+r.events.length+' 筆</small><div class="fileLabels">'+txt(fileLabels(r,fieldName))+'</div><div class="row"><select aria-label="移至資料夾" data-move="'+r.id+'"></select><button data-rename="'+r.id+'">改名</button><button data-del="'+r.id+'">'+(trash?'還原':'移入垃圾桶')+'</button></div></div>'
 }).join('')||'<p>沒有符合條件的檔案。</p>'
 for(let el of $('shelf').querySelectorAll('select'))opts(el,[['','未分類'],...choices()],a.find(r=>r.id===el.dataset.move).folder)
 }
 for(let k of ['findFile','byType','onDay','byFolder'])$(k).oninput=show
 show()
 async function change(r){if(s.id===r.id){s.folder=r.folder;$('title').value=r.title;await save();r.rev=s.rev}else await persist(r);show()}
 $('shelf').onchange=e=>{let r=a.find(x=>x.id===e.target.dataset.move);if(r){r.folder=e.target.value;change(r)}}
 $('shelf').onclick=async e=>{
 let {open,del,rename}=e.target.dataset,k=open||del||rename;if(!k)return;let r=a.find(v=>v.id===k)
 if(open){if(r.trash)return alert('請先還原此檔案。');await load(r);$('dialog').close();say('已開啟 '+filename(r));window.echoPanel(4)}
 else if(rename){let v=prompt('檔名',filename(r));if(v?.trim()){r.title=v.trim();await change(r)}}
 else if(r.trash||confirm('移入垃圾桶？可從垃圾桶還原。')){
  r.trash=!r.trash;await persist(r);await speech.focus();queueFit(r);if(k===s.id)await load(empty());show()
 }
 }
})
let cachedVoices=new Map()
function showCast(){
 const rows=s.events.filter(x=>x.speakerAuto&&Number.isInteger(x.who))
 const groups=[...new Set(rows.map(x=>x.who))]
 const label=k=>s.names?.[k]||'說話者 '+(k+1)
 $('cast').replaceChildren()
 $('meeting').textContent=(s.parts||s.events.length)?[day(s),s.folder||'未分類',...groups.map(label)].join(' · '):''
 for(let k of groups){
  let b=document.createElement('button')
  b.textContent=label(k)+' · '+rows.filter(e=>e.who===k).length+' 段'
  b.onclick=async()=>{
   let people=await get('voiceProfiles')||[]
   modal('說話者 · '+label(k),'<input id="newName" maxlength="32" placeholder="姓名或角色"><button id="renameSpeaker">整份改名</button><button id="remember">在此裝置記住聲音</button><p>請先回聽並確認本人同意。儲存聲音特徵，僅在此瀏覽器提供相似提示。姓名會隨筆記同步。</p><div class="row"><select id="combine"></select><button id="joinSpeaker">合併至所選人物</button></div><div id="turnList"></div>')
   $('newName').value=label(k)
   opts($('combine'),groups.filter(x=>x!==k).map(x=>[x,label(x)]))
   $('joinSpeaker').disabled=groups.length<2
   function update(){
    for(let e of rows)e.text=label(e.who)+' · '+clock(e.t)+' – '+clock(e.end)
    save();render();$('dialog').close()
   }
   $('joinSpeaker').onclick=()=>{if(confirm('本份錄音中這兩個人將合為同一人，確定？')){for(let e of rows)if(e.who===k)e.who=Number($('combine').value);cachedVoices.clear();update()}}
   $('renameSpeaker').onclick=()=>{let val=$('newName').value.trim();if(!val)return;s.names??={};s.names[k]=val;update()}
   $('remember').disabled=!cachedVoices.has(s.id+':'+k)
   $('remember').onclick=async()=>{
    let name=$('newName').value.trim()
    if(!name||!confirm('已取得本人同意，將聲音特徵「'+name+'」保存於此裝置？'))return
    await put('voiceProfiles',[...people.filter(x=>x.name!==name),{name,v:cachedVoices.get(s.id+':'+k)}])
    s.names??={};s.names[k]=name;update()
   }
   for(let e of rows.filter(x=>x.who===k)){
    let button=document.createElement('button');button.textContent='▶ '+clock(e.t)+' – '+clock(e.end)
    button.onclick=()=>{if(active)return;$('play').currentTime=e.t;$('play').ontimeupdate=()=>{if($('play').currentTime>=e.end){$('play').pause();$('play').ontimeupdate=null}};$('play').play()}
    let change=document.createElement('select')
    opts(change,groups.map(x=>[x,label(x)]),k)
    change.onchange=()=>{e.who=Number(change.value);cachedVoices.clear();update()}
    let row=document.createElement('div');row.className='row strip';row.append(button,change);$('turnList').append(row)
   }
  }
  $('cast').append(b)
 }
}
$('clearVoices').onclick=async()=>{
 let a=await get('voiceProfiles')||[]
 modal('本機聲音特徵','<p>重新分析後，點說話者可選擇記住。相似提示不代表身分已確認。</p><div id="voiceList"></div>')
 if(!a.length)$('voiceList').textContent='目前沒有已儲存的聲音。'
 for(let v of a){let b=document.createElement('button');b.textContent='移除 '+v.name;b.onclick=async()=>{a=a.filter(x=>x!==v);await put('voiceProfiles',a);b.remove()};$('voiceList').append(b)}
}

$('speakers').onclick=guard(async()=>{
 if(!s.parts)return say('請先錄音或匯入音檔。')
 if(s.events.some(e=>e.speakerAuto)&&!confirm('重跑分析會替換這份錄音現有的說話者分段，繼續？'))return
 processing++;let w
 try{
 $('whoState').textContent='正在載入 WeSpeaker…'
 let pcm=Float32Array.from(new Int16Array(await (await audio()).slice(44).arrayBuffer()),x=>x/32768)
 w=new Worker('./speaker.js',{type:'module'})
 let {turns,groups}=await new Promise((ok,no)=>{
 w.onerror=e=>no(Error(e.message||'模型載入失敗'))
 w.onmessage=({data})=>{if(data.error)no(Error(data.error));else if(data.turns)ok(data);else $('whoState').textContent='分析中 '+data.progress+'%'}
 w.postMessage({pcm,limit:Number($('num').value)},[pcm.buffer])
 })
 s.events=s.events.filter(e=>!e.speakerAuto)
 cachedVoices.clear();s.names={}
 let known=await get('voiceProfiles')||[]
 groups.forEach((v,i)=>{
  cachedVoices.set(s.id+':'+i,v)
  let scores=known.map(p=>[p.name,v.reduce((n,x,j)=>n+x*p.v[j],0)]).sort((a,b)=>b[1]-a[1])
  if(scores[0]?.[1]>.65&&scores[0][1]-(scores[1]?.[1]||0)>.10)s.names[i]='可能是'+scores[0][0]
 })
 for(let r of turns)s.events.push({id:id(),kind:'說話者分段',speakerAuto:true,who:r.who,t:r.t,end:r.end,text:(s.names[r.who]||'說話者 '+(r.who+1))+' · '+clock(r.t)+' – '+clock(r.end),img:''})
 await save();view=0;render();$('whoState').textContent='推估 '+new Set(turns.map(t=>t.who)).size+' 位，點時間軸回聽。重跑會替換先前分段。'
 }catch(e){$('whoState').textContent=e.message}finally{w?.terminate();processing--;actionState()}
})
window.addEventListener('unhandledrejection',e=>say('操作未完成 · '+String(e.reason?.message||e.reason)))
let voiceVersion=null
const releaseVoice=()=>{worker?.terminate();worker=null;voiceVersion=null}
const speech=await initSpeech({doc:()=>s,get,put,scope,tw,busy:()=>busy()||modelBusy(),release:releaseVoice}).catch(()=>({focus(){},interrupt(){},review(){},current(){return null}}))
desk=home({$,get,keys,doc:()=>s,load,save,blocked:busy,active:()=>active,filename,day,clock,say,render,event})
mountReview({$,get,put,doc:()=>s,active:()=>active,clock,open:$('studyNow')})
$('nextDo').onclick=runNext
new MutationObserver(actionState).observe($('handout'),{attributes:true,attributeFilter:['hidden']})
$('guideButton').onclick=async()=>{
 try{const {openGuide}=await import('./guide.js');if(!$('dialog').open)openGuide(modal)}
 catch{say('說明暫時無法開啟，請重新載入後再試。')}
}
$('flow').insertAdjacentHTML('afterend','<p class="bookHint">依原文繪製圖解。若要指定步驟，可在一則手記寫下「提出問題 → 蒐集資料 → 分析結果」。配圖會附上出處。</p>')
mountCommons({$,doc:()=>s,save:async()=>{if(!await save())throw Error('儲存失敗');render()},blocked:busy,say,anchor:$('flow').nextElementSibling})
await school.init()
noteMeta=mountTags({anchor:$('count').parentElement,doc:()=>s,school,student,active:()=>active||!!pending,save,say})
// Transcribe one saved block at a time. Never replace annotations or manually edited text.
let stopRetry=false
$('retryText').onclick=async()=>{
 if($('retryText').dataset.running){stopRetry=true;say('完成這段後停止。');return}
 if(busy()||modelBusy())return say('請等錄音和轉寫完成再試。')
 if(!s.parts)return say('請先錄音或匯入影音。')
 if(!languages.consent())return
 const target=s
 const button=$('retryText')
 if(!confirm('要用目前的語言與模型重新轉寫？會更新未編輯的初稿，保留原音、手動修正、標記與字幕。'))return
 stopRetry=false;processing++
 button.dataset.running='1';button.textContent='停止重新轉寫';actionState()
 delete $('engine').dataset.err
 let pos=0,updated=0
 try{
  for(let i=0;i<target.parts&&!stopRetry&&s===target;i++){
   const stored=await get(target.id+':'+i)
   if(!(stored instanceof Int16Array))throw Error('缺少錄音片段。')
   const start=pos/16000
   pos+=stored.length
   const row=target.events.find(e=>e.kind==='錄音初稿'&&Math.abs(e.t-start)<.001&&Math.abs(e.end-pos/16000)<.001)
   if(row&&(row.original!=null||row.star))continue
   say('重新轉寫第 '+(i+1)+' / '+target.parts+' 段')
   const result=await new Promise(resolve=>enqueue({retry:true,resolve,pcm:Float32Array.from(stored,x=>x/32768),t:start,end:pos/16000}))
   if(s!==target)break
   if(result.error)throw Error(result.error)
   if(!result.text||row&&(row.original!=null||row.star||!target.events.includes(row)))continue
   const data={text:result.text,unknown:false,hits:match(result.text),spoken:result.detected,detected:result.detected.length===1?result.detected[0]:''}
   if(row)Object.assign(row,data)
   else target.events.push({...data,id:id(),kind:'錄音初稿',img:'',t:start,end:pos/16000})
   if(!await save())throw Error('儲存失敗，請檢查空間。')
   updated++
  }
  if(target===s){render();say((stopRetry?'已停止。':'')+'更新 '+updated+' 段初稿，請核對原音。')}
 }catch(e){say('無法完成轉寫。'+e.message)}
 finally{processing--;delete button.dataset.running;button.textContent='重新轉寫';updateEngine()}
}

const gain=mountGain({$,wav,link,active:()=>active,modeLocked:()=>!!processing})
const languages=mountLanguages($('lang'),$('langInfo'))
const useTurbo=mountPrecision($('lang'),$('langInfo'),busy,say)
const media=mountVideo({
 anchor:$('lang').closest('.row'),doc:()=>s,blocked:busy,say,capture,page,
 addCues:async (rows,name)=>{
  const target=s
  const added=rows.map(r=>({...r,id:id(),hits:match(r.text)}))
  target.events.push(...added)
  if(!await save()){
   const undo=new Set(added)
   target.events=target.events.filter(r=>!undo.has(r))
   throw Error('字幕未儲存，請檢查裝置空間。')
  }
  if(s===target){latestInput=name;view=0;render();window.echoPanel(4)}
 }
})
$('asr').addEventListener('change',checkTai)
await load(empty())
$('title').oninput=()=>save()
mountNetwork($('netMain'))
$('cloud').setAttribute('aria-label','儲存與備份')
$('askEcho').onclick=guard(async()=>{
 await $('history').onclick()
 await $('openChat').onclick()
})
$('newTemplate').onclick=guard(async()=>{await $('history').onclick();await $('openChat').onclick();$('chatInput').value='/新增模板';$('send5').click()})
$('reserve').ontoggle=()=>{if($('reserve').open)reserve.list($('backupList'))}
const player=$('play')
player.addEventListener('timeupdate',()=>{$('elapsed').textContent=clock(player.currentTime)+' / '+clock(s.length)})
player.addEventListener('play',()=>$('listen').textContent='暫停')
player.addEventListener('pause',()=>$('listen').textContent='播放')
$('listen').onclick=()=>player.paused?player.play():player.pause()
$('back10').onclick=()=>player.currentTime=Math.max(0,player.currentTime-10)
$('skip10').onclick=()=>player.currentTime=Math.min(s.length,player.currentTime+10)
$('rate').onchange=()=>player.playbackRate=Number($('rate').value)
for(let [k,ext] of [['asMd','md'],['asText','txt'],['asSrt','srt']])$(k).onclick=guard(()=>{
 let rows=ordered(),result=''
 if(ext==='srt'){
  let precise=rows.some(r=>r.kind==='精轉'),hasSubs=rows.some(e=>e.subtitle)
  const stamp=n=>new Date(n*1000).toISOString().slice(11,23).replace('.',',')
  result=rows.filter(e=>(hasSubs?e.subtitle:e.kind===(precise?'精轉':'錄音初稿'))&&!e.unknown&&Number.isFinite(e.t)&&Number.isFinite(e.end)).map((e,i)=>(i+1)+'\n'+stamp(e.t)+' --> '+stamp(e.end)+'\n'+e.text.replace(/\n+/g,' ')).join('\n\n')
 }else{
  result=rows.map(e=>'['+clock(e.t)+'] '+e.kind+'　'+(e.task?(e.done?'[x] ':'[ ] '):'')+e.text).join('\n\n')
  if(result&&tagsOf(s.tags).length)result=tagsOf(s.tags).map(t=>'#'+t.replace(/[<>]/g,'')).join('　')+'\n\n'+result
  if(ext==='md')result='# '+filename(s)+'\n\n'+sections(s.template,rows).map(([name,items])=>'## '+name+'\n'+(items.map(e=>'- '+clock(e.t)+' '+e.text).join('\n')||'不清楚')).join('\n\n')+'\n\n## 完整時間軸\n'+result
 }
 if(!result)return say('不清楚，尚無可匯出的對應內容。')
 link($('downloads'),filename(s)+'.'+ext,new Blob([result],{type:'text/plain;charset=utf-8'})).click()
})
$('recommend').onclick=async()=>{
 const {classify}=await import('./learn.js')
 const examples=await get('training')||[]
 const material=[s.title,...s.events.map(e=>e.text),$('note').value].join(' ')
 let r=await classify(material,fieldName,[...(await get('webTraining')||[]),...examples])
 modal('推薦詞庫','<p>根據課名、教材及筆記推薦科目與領域。僅是建議，點選才會套用。</p><div id="choices"></div><p>選擇實際使用的國教院詞庫</p><select id="truth" style="width:100%"></select><p class="muted" id="trained"></p><div class="row"><button id="fit" class="primary">確認並學習</button><button id="backstep">撤銷最近一次</button><button id="clearlearn">清除學習</button></div><small>只在本機更新領域分類器的輸出層。保留最近 200 筆特徵和領域標籤，與錯詞修正分開管理。</small>')
 opts($('truth'),fields.map(([n,name])=>[n,name]),s.field)
 function count(){$('trained').textContent='本機訓練樣本 '+examples.length+' 筆 · '+(r?'請檢查選擇的詞庫是否正確。':'不清楚，請先加入含中文專有名詞的筆記或教材。')}
 count()
 function apply(n){fieldsFor(n);$('field').onchange();$('dialog').close()}
 for(const d of school.recommend(material)){let b=document.createElement('button');b.textContent=d.course;b.className='primary';b.onclick=()=>school.choose(d);$('choices').append(b)}
 if(r)for(let [n,name] of r.options){let b=document.createElement('button');b.textContent=name;b.onclick=()=>apply(n);$('choices').append(b)}
 $('fit').disabled=!r
 $('fit').onclick=async()=>{let label=$('truth').value;examples.push({h:r.h,label});await put('training',examples.slice(-200));apply(label);say('已在本機學習，下一次推薦將套用修正。')}
 $('backstep').onclick=async()=>{examples.pop();await put('training',examples);count()}
 $('clearlearn').onclick=async()=>{if(confirm('移除本機所有領域訓練範例？')){examples.splice(0);await put('training',[]);count()}}
}
for(let [key,path] of Object.entries({shoot:'M3 7h4l2-3h6l2 3h4v13H3z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',highlight:'M5 21V3h14l-4 5 4 5H5',memo:'M4 20l1-5L17 3l4 4L9 19z M14 6l4 4'}))$(key).insertAdjacentHTML('afterbegin','<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+path+'"/></svg>')

mount($('pick6'))
$('draft6').onclick=guard(async()=>{
 read()
 const doc=s,rows=ordered().filter(e=>!e.unknown&&!e.speakerAuto&&e.kind!=='AI 草稿'&&e.text)
 if(!rows.length)return say('不清楚，請先加入逐字稿或手記。')
 const lines=a=>a.map(e=>clock(e.t)+' '+e.text).join('\n')
 processing++
 try{
  const r=await answerAI('整理','製作講義。章節依序為 '+headings(doc.template).join('、'),lines(rows))
  if(doc!==s)return say('已切換檔案，請重新整理。')
  const groups=sections(doc.template,rows)
  const fallback=groups.some(g=>g[1].length)?groups.map(([h,a])=>h+'\n'+(lines(a)||'不清楚')).join('\n\n'):lines(rows)
  modal('講義草稿 · 請核對原文','<p id="route6"></p><textarea id="resultAI" rows="10"></textarea><button id="keepAI">加入手記</button>')
  $('route6').textContent=[...(r.log||[]),r.label||'本機原文'].join(' ｜ ')
  $('resultAI').value=r.answer||fallback
  vote($('dbody'),r)
  $('keepAI').onclick=()=>{if(s===doc)event('AI 草稿',$('resultAI').value,'',null);$('dialog').close()}
 }finally{processing--;actionState()}
})

await initPersonal({get,put},()=>busy()||modelBusy()).catch(()=>say('個人學習無法啟用，仍可使用原文。'))
async function commitSync(database,doc,rev,result,check){
 const mark=id(),key='s'+doc.id,pair='echo-pair:'+result.link.book.docId
 const next={...result.doc,syncMark:mark,rev:id(),updated:Date.now()}
 await new Promise((ok,no)=>{
  const tx=database.transaction('data','readwrite'),store=tx.objectStore('data')
  const a=store.get(key),b=store.get(pair)
  let reason
  b.onsuccess=()=>{
   try{
    check()
    if(a.result?.rev!==rev||a.result?.syncMark!==doc.syncMark||a.result?.trash)throw Error('本機版本變動，請重新開啟後比對。')
    if(b.result&&b.result!==doc.id)throw Error('這篇已在另一份筆記配對。')
    store.put(mark,'echo-mark:'+doc.id)
    store.put(result.link,'echo-link:'+doc.id)
    store.put(doc.id,pair)
    store.put(next,key)
   }catch(e){reason=e;tx.abort()}
  }
  tx.oncomplete=ok
  tx.onabort=()=>no(reason||Error('同步儲存失敗，請先備份並確認可用空間。'))
 })
 if(doc!==s||doc.rev!==rev){syncTools?.stop();throw Error('請從檔案庫重新開啟剛同步的筆記。')}
 Object.assign(doc,next)
 $('title').value=s.title
 register(s.template,s.templateSections);select(s.template)
 invalidate();desk?.changed(s);render()
}
const openSync=async file=>{
 if(busy())return say('請先等候目前操作完成。')
 const doc=s
 try{
   if(!syncTools){
    const {syncController}=await import('./sync-panel.mjs')
    syncTools??=syncController({$,modal,current:()=>s,ready:()=>!busy()&&!modelBusy()&&!s.trash,get,db,commit:commitSync})
   }
   if(doc!==s||busy())return
   const dispose=syncTools.open(file)
   if(dispose)clean=dispose
 }catch(e){say('同步暫時無法開啟。'+e.message)}
}
$('textSync').onclick=()=>openSync()
mountImports({$,modal,doc:()=>s,active:()=>active,blocked:()=>busy()||modelBusy(),say,handlers:{
 material:addMaterials, media:importMedia, subtitle:media.captions, sync:openSync,
 backup:async file=>{
   if(file.size>850000000)throw Error('備份太大。')
   processing++
   try{await restore(new Uint8Array(await file.arrayBuffer()))}finally{processing--;actionState()}
 },
 notes:async(file,rows,created)=>{
   if(!await save())throw Error('目前筆記無法儲存。')
   const next=empty()
   next.title=file.name.slice(0,-4).slice(0,96)
   next.created=created
   next.events=rows.map(row=>({...row,id:id(),img:'',hits:[]}))
   await persist(next)
   await load(next);window.echoPanel(4)
   say('已另存 '+rows.length+' 筆手記。')
 }
}})
mountStorage({button:$('cloud'),modal,guard,bundle,restore,current:()=>s,save,privateSync:null})
if(new URLSearchParams(location.search).get('sync')==='open'&&!$('dialog').open)openSync()
if(new URLSearchParams(location.search).get('import')==='open'&&!$('dialog').open)$('importFiles').click()
