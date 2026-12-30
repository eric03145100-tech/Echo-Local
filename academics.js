import {createAdvisor} from './tags.mjs'
import {networkOn,serviceFetch} from './network.js'
const $=id=>document.getElementById(id)
const clean=t=>String(t||'').normalize('NFKC').toLowerCase().replaceAll('臺','台').trim()
const plain=t=>clean(t).replace(/\s/g,'')
const node=(tag,t,c)=>{let e=document.createElement(tag);e.textContent=t;if(c)e.className=c;return e}
const general='不分領域',key=d=>/^m\d{2,5}$/.test(d.field)?d.field.slice(1):''
export const scope=d=>d.course||d.campus?JSON.stringify([d.field,d.campus||'',d.course||'']):d.field
const subject=d=>({field:d.field,campus:d.campus||'',course:d.course||''})
export function study({data,terms,fields,fieldName,short,student,get,put,modal,doc,blocked,selectField,update,tw,privateSite,official,original,corrections}){
 const {details,labels,departments,aliases}=data
 const keys=Object.keys(labels).sort()
 const byCode=k=>Object.keys(details).filter(c=>c.startsWith(k))
 const courses=k=>Object.entries(details[k]?.subjects||{})
 const names=k=>[2,3,4,5].filter(i=>i<=k.length).map(i=>labels[k.slice(0,i)])
 const path=k=>[...new Set(names(k))].join(' › ')
 const targets=keys.filter(k=>k.length===5).flatMap(k=>courses(k).map(([course,items])=>({course,items,field:'m'+k})))
 const advise=createAdvisor(targets,tw)
 const recentKey='echoChoices2',mineKey='echoCourses2'
 const personal=new Map(), network=new Map()
 let recent=[],mine=[],searchIndex,scheduled,loading,iteration=0,redraw=()=>{}
 const display=d=>d.course||d.campus||short(d.field)
 const advanced=d=>[d.campus,d.course&&short(d.field)].filter(Boolean).join(' · ')
 const auto=()=>localStorage.echoLex!=='off'
 const defaultPrompts=['微積分','大學國文','統計學','程式設計','小組作業','會議紀錄']
 function describe(d){
  const k=key(d), group=details[k], names=group?.subjects
  const item=d.course&&names&&Object.hasOwn(names,d.course)?names[d.course]:null
  const items=item|| (labels[k]?byCode(k).flatMap(c=>courses(c).flatMap(x=>x[1])):[])
  const ids=group?.ids||(Object.hasOwn(terms,d.field)?[d.field]:[])
  // Outbound search topics only come from bundled entries. Never build a URL from a note or custom name.
  const topic=item?Object.keys(names).find(n=>n===d.course):labels[k]||fields.find(f=>String(f[0])===d.field)?.[1].replace(/學術名詞$/,'')||({不分領域:'教育學',戲劇與西洋戲劇:'戲劇',舞台設計與燈光:'舞臺設計',都市計畫:'都市計畫',法律與公共政策:'公共政策',語言與文學:'語言學',社會工作:'社會工作',餐飲旅宿:'旅館'})[d.field]
  return {items,ids,topic:topic||'教育學',base:labels[k],preset:!!item}
 }
 function index(){
  const rows=[]
  function add(d,title,cap,hints='',kind=''){
   rows.push({d,title,cap,kind,text:plain([title,cap,key(d),hints].join(' ')),main:plain(title)})
  }
  for(const {course,field,items} of targets)add({field,course},course,'科目 · '+path(field.slice(1)),items.join(' '),'科目')
  for(const k of keys)add({field:'m'+k},labels[k],['','','領域','學門','學類','細學類'][k.length]+' '+k+' · '+path(k),names(k).join(' '),'分類')
  for(const [school,department,k] of departments){
   const abb=aliases[school]||[]
   add({field:'m'+k,campus:school+' · '+department},department,school+' · '+labels[k]+' '+k,
    [school,...abb].map(s=>s+department.replace(/學系$/,'系')).join(' ')+' '+abb.map(s=>s+department).join(' '),'校系')
  }
  for(const f of Object.keys(fieldName))if(!f.startsWith('m')&&f!==general)add({field:f},short(f),'專業詞庫',fieldName[f],'其他')
  return rows
 }
 function keep(d){
  const unique=l=>[subject(d),...l.filter(a=>scope(a)!==scope(d))]
  recent=unique(recent).slice(0,8)
  if(d.course&&!describe(d).preset){mine=unique(mine);put(mineKey,mine)}
  put(recentKey,recent)
 }
 function choose(d,origin='manual'){
  if(origin!=='auto'){
   keep(d)
   if($('dialog').open)$('dialog').close()
  }
  selectField({...subject(d),subjectOrigin:origin})
 }
 function picker(){
  modal('選擇科目或科系','<div id="picker"><input id="findSubject" type="search" aria-label="搜尋科目或科系" placeholder="輸入科目、學校、系名或關鍵字" autocomplete="off"><div class="row" id="filterLine"><select id="fieldGroup" aria-label="篩選領域"></select><button id="freeCourse">＋ 新增科目</button></div><div id="suggest" class="results"></div><div class="row"><button id="allFields">一般／通識</button><button id="autoPick">推薦詞庫</button><a href="./sources.html" target="_blank" rel="noopener">資料來源</a></div></div>')
  const box=$('suggest'),search=$('findSubject'),group=$('fieldGroup')
  group.add(new Option('所有領域',''))
  for(let k of keys.filter(x=>x.length===2))group.add(new Option(labels[k],k))
  function button(d,title,cap,act=()=>choose(d)){
   let b=node('button','','result')
   b.append(node('span',title),node('small',cap))
   b.onclick=act;box.append(b)
  }
  const heading=t=>box.append(node('h3',t))
  function draw(){
   const q=clean(search.value),g=group.value, parts=q.split(/\s+/)
   box.replaceChildren()
   const current=doc()
   if(!q&&!g){
    if(current.campus||details[key(current)]){
     heading(current.campus||short(current.field))
     button({field:current.field,campus:current.campus},'使用整個領域的詞庫',short(current.field))
     for(let [course,w] of courses(key(current)))button({...subject(current),course},course,w.slice(0,3).join('、'))
    }
    if(recent.length){heading('最近使用');for(const d of recent)button(d,display(d),advanced(d)||short(d.field))}
    heading('常用科目')
    for(let title of defaultPrompts){
     let d=targets.find(r=>r.course===title);if(d)button(d,title,short(d.field))
    }
    const more=node('button','瀏覽所有科目與校系');more.onclick=()=>{drawAll()};box.append(more)
    if(mine.length){heading('我的科目');for(const d of mine)button(d,display(d),advanced(d))}
   }else drawAll()
   function drawAll(){
    box.replaceChildren()
    const a=mine.map(d=>({d,title:display(d),cap:'我的科目 · '+advanced(d),main:plain(d.course),text:plain(d.course+advanced(d))}))
    const ranked=[...a,...(searchIndex??=index())].filter(x=>(!g||key(x.d).startsWith(g))&&parts.every(t=>x.text.includes(t)))
    if(q){
     const score=x=>x.main===plain(q)?0:x.main.startsWith(q)?1:x.main.includes(q)?2:x.kind==='校系'?3:4
     ranked.sort((a,b)=>score(a)-score(b))
    }else if(g)ranked.sort((a,b)=>Number(b.kind==='分類')-Number(a.kind==='分類'))
    heading(ranked.length?ranked.length+' 筆結果':'找不到相符項目，可新增自己的科目')
    let start=0
    const next=node('button','顯示更多')
    function page(){
     next.remove()
     for(const {d,title,cap,kind} of ranked.slice(start,start+40)){
      const active=kind==='科目'&&d.field===current.field?{...d,campus:current.campus}:d
      button(active,title,cap)
     }
     start+=40;if(start<ranked.length)box.append(next)
    }
    next.onclick=page;page()
   }
   box.scrollTop=0
  }
  search.oninput=group.onchange=draw
  search.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&search.value.trim())box.querySelector('button')?.click()}
  $('freeCourse').onclick=()=>custom(search.value,group.value)
  $('allFields').onclick=()=>choose({field:general})
  $('autoPick').onclick=()=>$('recommend').click()
  draw()
 }
 function custom(v,g){
  const cur=doc()
  modal('新增科目','<label>科目名稱<input id="courseName" maxlength="60" placeholder="例如　專題研究"></label><label>沿用哪個領域的詞庫？<select id="courseBase"></select></label><p class="muted">會另外記住這門課的新詞和修正。</p><div class="row"><button id="goBack">返回</button><button class="primary" id="goUse">建立並使用</button></div>')
  let sel=$('courseBase')
  sel.add(new Option('一般／通識',general))
  if(!cur.field.startsWith('m')&&cur.field!==general)sel.add(new Option(short(cur.field),cur.field))
  for(const k of keys.filter(k=>k.length===2)){
   let opt=node('optgroup','');opt.label=labels[k]
   for(let c of keys.filter(c=>c.startsWith(k)))opt.append(new Option(labels[c],'m'+c))
   sel.append(opt)
  }
  sel.value=g?'m'+g:cur.field
  const name=$('courseName');name.value=v.trim().slice(0,60)
  $('goUse').onclick=()=>{
   const course=name.value.trim();if(!Object.hasOwn(fieldName,sel.value))return;if(!course){name.focus();return}
   choose({field:sel.value,course,campus:sel.value===cur.field?cur.campus:''})
  }
  $('goBack').onclick=picker;name.focus()
 }
 function paint(){
  const d=doc()
  $('coursePick').firstElementChild.textContent=d.course||d.campus|| (d.field===general?'選擇科目（選填）':short(d.field))
  $('coursePick').lastElementChild.textContent=d.course?advanced(d):d.campus?short(d.field):''
  $('coursePick').title=display(d)
  $('subject').parentElement.hidden=student()
  $('coursePick').parentElement.hidden=!student()
  $('title').placeholder=d.course?d.course+' · 本次標題（選填）':'筆記標題（選填）'
 }
 function state(d){
  let k=scope(d)
  if(!personal.has(k))personal.set(k,{words:[],auto:[],omit:[]})
  return personal.get(k)
 }
 function rows(d=doc()){
  let {items,ids,preset}=describe(d),v=state(d),seen=new Map(),out=[]
  function add(w,label,en='',kind=''){
   const n=clean(w)
   if(!n||kind==='auto'&&v.omit.includes(n))return
   if(seen.has(n)){const row=seen.get(n);if(en&&!row[2])row[2]=en;return}
   let row=[w,label,en,kind];seen.set(n,row);out.push(row)
  }
  for(let w of v.words)add(w,'我新增的','','own')
  for(let w of corrections(d))add(w,'手動修正')
  for(let w of v.auto)add(w,'筆記學習','','auto')
  for(let w of items)add(w,preset?'科目':'領域')
  for(const w of original(d))add(w,'基本詞彙')
  for(let [w,src] of network.get(scope(d))?.items||[])add(w,src,'','auto')
  for(let i of ids)for(let [w,en] of terms[i]||[])add(w,'國教院',en)
  return out
 }
 let memory
 function words(){
  const d=doc(),id=scope(d)
  if(memory?.id!==id)memory={id,list:rows(d).map(x=>x[0])}
  return memory.list
 }
 function refresh(changed=true){memory=null;update(changed);redraw()}
 function saveLocal(d){return put('lexLocal2:'+scope(d),state(d))}
 function capture(e){
  if(localStorage.echoPersonal==='off'||e.unknown||(!['手記','重點'].includes(e.kind)&&!e.original))return
  const d=doc(),v=state(d),raw=e.text.slice(0,5000),seen=new Set(words().map(clean))
  const candidates=new Set(Array.from(raw.matchAll(/(?:#|＃|專有名詞[：:]|關鍵字[：:]|術語[：:])\s*([\p{L}\d-]{2,24})|[「《]([^」》\n，。！？]{2,16})[」》]/gu),m=>m[1]||m[2]))
  // Unmarked words require two independent saved notes. Ignore common words and raw transcripts.
  if(Intl.Segmenter){
   const seg=new Intl.Segmenter('zh-TW',{granularity:'word'})
   const previous=d.events.filter(x=>x.id!==e.id&&['重點','手記'].includes(x.kind)).slice(-100).map(x=>x.text.slice(0,5000)).join('\n')
   for(const {segment:w,isWordLike:yes} of seg.segment(raw))
    if(yes&&/^(?:[\u3400-\u9fff]{3,12}|[A-Za-z]{4,24})$/.test(w)&&previous.includes(w)&&!/^(?:我們的|這個是|請回聽|已標記|老師說|不知道|接下來|的時候|為什麼|是不是|怎麼樣|不清楚)$/.test(w))candidates.add(w)
  }
  const fresh=[...candidates].filter(w=>!seen.has(clean(w))&&!v.omit.includes(clean(w))&&!/^\d+$/.test(w)).slice(0,30)
  if(fresh.length){v.auto=[...fresh,...v.auto].slice(0,1000);memory=null;saveLocal(d).catch(()=>message('本機空間不足，未儲存新詞。'))}
 }
 function message(t){for(let id of ['lexState','learning'])if($(id))$(id).textContent=t}
 function status(){
  const web=network.get(scope(doc()))
  message(!auto()?'自動補詞已暫停':!networkOn()?'目前離線，仍可使用已存詞彙。':web?.time?'上次更新 '+new Date(web.time).toLocaleDateString('zh-TW')+' · 已收錄 '+web.items.length+' 個網路詞彙':'連網使用時每天自動檢查。')
 }
 function schedule(ms=900){
  clearTimeout(scheduled)
  scheduled=setTimeout(()=>{if(document.hidden)return;if(blocked())return schedule(30000);fetchTerms(false)},ms)
 }
 async function activate(){
  const d=doc(),k=scope(d),n=++iteration
  memory=null;paint()
  const ids=describe(d).ids
  let [saved,web,...officialRows]=await Promise.all([get('lexLocal2:'+k),get('lexWeb2:'+k),...(privateSite?ids.map(i=>get('lex5:'+i)):[])])
  officialRows.forEach((rows,n)=>{
   if(rows?.items?.length)terms[ids[n]]=[...new Map([...terms[ids[n]],...rows.items].map(row=>[row[0],row])).values()]
  })
  if(n!==iteration||scope(doc())!==k)return
  if(saved&&!personal.get(k)?.words.length&&!personal.get(k)?.auto.length)personal.set(k,saved)
  if(web)network.set(k,web)
  refresh(false);status();schedule()
 }
 async function fetchTerms(force=false){
  const d=subject(doc()),k=scope(d)
  if(!networkOn()){status();return '連網關閉，使用本機詞庫。'}
  if(!force&&!auto())return '自動補詞已暫停。'
  if(blocked()){schedule(20000);return '錄音或處理中，稍後再更新。'}
  if(loading){if(loading!==k)schedule(5000);return '正在更新詞庫。'}
  let old=network.get(k)||{items:[]}
  if(!force&&(Date.now()-(old.time||0)<86400000||Date.now()-(old.attempt||0)<1800000))return '已使用最近的詞庫。'
  loading=k
  const {topic,items,base,ids}=describe(d)
  let ok=false, count=0,added=new Map(old.items),reason=''
  const visible=()=>scope(doc())===k
  try{
   if(visible())message('正在檢查公開詞彙…')
   const tasks=[crawl(topic,base,items,tw,old.cursor)]
   if(privateSite&&ids.length)tasks.push(official(d.field,ids[0],force))
   const [wiki,bank]=await Promise.allSettled(tasks)
   if(!networkOn()||!force&&!auto())return '更新已停止。'
   let cursor=old.cursor
   if(wiki.status==='fulfilled'){
    ok=true;cursor=wiki.value.cursor
    const initial=new Set([...items,...old.items.map(x=>x[0]),...ids.flatMap(i=>(terms[i]||[]).map(t=>t[0]))].map(clean))
    for(const w of wiki.value.words)if(!initial.has(clean(w))&&!state(d).omit.includes(clean(w))){added.set(w,'維基百科 · '+wiki.value.source);count++}
   }else reason='百科來源暫時無法讀取。'
   if(bank?.status==='fulfilled'&&bank.value)ok=true
   const data={items:[...added].slice(-1200),time:ok?Date.now():old.time,attempt:Date.now(),cursor}
   await put('lexWeb2:'+k,data);network.set(k,data)
   let result=ok?reason+'已檢查公開來源，新增 '+count+' 個百科詞彙。'+(bank?.value||''):'暫時無法取得新詞，已保留本機詞庫。'
   if(visible()){refresh(false);message(result)}
   return result
  }catch{if(visible())message('更新失敗，保留原詞庫。');return '更新失敗，保留原詞庫。'}
  finally{loading=null}
 }
 function dictionary(){
  const d=doc(),v=state(d)
  modal('詞庫 · '+display(d),`<div id="vocab">
  <div class="row"><input id="newTerm" class="grow" aria-label="新詞" placeholder="輸入新詞，多個詞用逗號分開"><button id="saveTerm" class="primary">新增</button></div>
  <div class="row" id="toggles"><label><input type="checkbox" id="autoTerms"> 連網時自動補詞</label><button id="syncTerms">立即更新</button></div>
  <p id="lexState" class="muted" role="status"></p>
  <details><summary>本次錄音與修正紀錄</summary><label>細分行業<select id="job"></select></label><label>僅這次使用，逗號分隔<textarea id="custom" rows="2"></textarea></label><button id="use">套用</button><div id="learn"></div></details>
  <div class="row"><input id="look" class="grow" type="search" aria-label="搜尋詞庫" placeholder="搜尋中文或英文"><select id="origin" aria-label="來源"><option value="">全部</option><option value="own">我新增的</option><option value="auto">自動加入</option><option value="base">內建</option></select></div>
  <small id="totalWords" role="status"></small><div id="list" class="results"></div>
  <details><summary>新詞從哪裡來？</summary><p>每門課分開保存。手記中的 #關鍵字、書名、引號用詞及重複詞會在本機累積，可從「自動加入」移除。關閉個人學習會停止從手記收詞。</p>
  <p>開啟連網後，使用時每日依內建主題從中文維基百科擷取相關條目名稱。只作術語提示，不會改寫原稿。關閉連網會保留已下載的詞。</p><a href="./sources.html" target="_blank" rel="noopener">資料來源與授權</a></details></div>`)
  $('job').parentElement.hidden=student()
  $('job').replaceChildren(new Option('不限',''),...data.industry[d.industry].items.map(x=>new Option(x,x)))
  $('job').value=d.job||'';$('custom').value=d.custom||''
  $('use').onclick=()=>{d.job=$('job').value;d.custom=$('custom').value;refresh();$('dialog').close()}
  $('autoTerms').checked=auto()
  $('autoTerms').onchange=()=>{
   localStorage.echoLex=$('autoTerms').checked?'on':'off'
   if($('autoLearn'))$('autoLearn').checked=auto()
   status();if(auto())schedule()
  }
  $('syncTerms').onclick=async()=>{let b=$('syncTerms');b.disabled=true;try{message(await fetchTerms(true))}finally{b.disabled=false}}
  status()
  $('newTerm').onkeydown=e=>{if(!e.isComposing&&e.key==='Enter')$('saveTerm').click()}
  $('saveTerm').onclick=async()=>{
   const arr=$('newTerm').value.split(/[,，、;；\n]/).map(x=>x.trim()).filter(Boolean)
   if(!arr.length||arr.some(w=>w.length>60))return message('請輸入新詞，每個詞最多 60 字。')
   const set=new Set(rows().map(x=>clean(x[0]))),fresh=[]
   for(let w of arr)if(!set.has(clean(w))){fresh.push(w);set.add(clean(w))}
   if(!fresh.length)return message('這些詞已在詞庫裡。')
   const before=v.words;v.words=fresh.concat(v.words)
   try{await saveLocal(d)}catch{v.words=before;return message('無法儲存新詞，請檢查可用空間。')}
   $('newTerm').value=$('look').value=$('origin').value=''
   refresh();message('已加入 '+fresh.length+' 個新詞。')
  }
  let all
  function show(){
   if(!$('vocab')||d!==doc())return
   const q=clean($('look').value),src=$('origin').value,box=$('list')
   const found=all.filter(([t,tag,en,kind])=>(!src||(kind||'base')===src)&&clean(t+' '+en).includes(q))
   $('totalWords').textContent=found.length+' 個詞'
   box.replaceChildren()
   let start=0
   const next=node('button','顯示更多')
   function draw(){
    next.remove()
    for(const [w,tag,en,kind] of found.slice(start,start+50)){
     let line=node('div','','term'),name=node('span',w)
     if(en)name.append(node('small',en))
     line.append(name,node('small',tag))
     if(kind){
      let x=node('button','移除');x.setAttribute('aria-label','移除 '+w)
      x.onclick=async()=>{
       if(kind==='own')v.words=v.words.filter(t=>t!==w)
       else {v.auto=v.auto.filter(t=>clean(t)!==clean(w));v.omit=[...new Set([...v.omit.filter(t=>t!==clean(w)),clean(w)])].slice(-2000)}
       await saveLocal(d);refresh();message('已移除「'+w+'」。')
      }
      line.append(x)
     }
     box.append(line)
    }
    start+=50;if(start<found.length)box.append(next)
   }
   next.onclick=draw;draw()
  }
  redraw=()=>{if($('vocab')&&d===doc()){all=rows();show()}}
  $('look').oninput=$('origin').onchange=show;redraw()
 }
 function recommend(raw){
  const q=plain(raw)
  if(!q)return []
  return targets.map(d=>[d,(q.includes(plain(d.course))?6:0)+d.items.filter(w=>q.includes(plain(w))).length]).filter(a=>a[1]>=2).sort((a,b)=>b[1]-a[1]).slice(0,3).map(a=>a[0])
 }
 async function init(){
  const valid=d=>d&&Object.hasOwn(fieldName,d.field)
  recent=((await get(recentKey))||[]).filter(valid)
  mine=((await get(mineKey))||[]).filter(valid)
  $('coursePick').onclick=picker
  window.addEventListener('echo-network',()=>{status();if(networkOn())schedule()})
  window.addEventListener('online',()=>schedule())
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule()})
  setInterval(()=>schedule(),3600000)
 }
 return {init,activate,paint,choose,picker,advise,dictionary,words,fetchTerms,capture,refresh,recommend,display,last:()=>recent.find(d=>d.field.startsWith('m')||d.field===general)}
}
// Only use public title links. No article bodies, arbitrary URLs, user-supplied topics or executable markup.
export async function crawl(topic,base,items,tw,cursor){
 const fragments=new Set()
 for(const w of [topic,base,...items].filter(Boolean)){
  for(let i=0;i<w.length-1;i++){
   const p=w.slice(i,i+2)
   if(/^[一-龥]{2}$/.test(p)&&!['其他','概論','實務','導論','研究','原理','基礎','應用','普通','概念','理論','實習','實作','介紹','入門','方法','專題','大學','分析','設計'].includes(p))fragments.add(p)
  }
 }
 const topics=[...new Set([topic,base,...items.slice(0,3)].filter(Boolean))]
 let source=topics[(cursor?.index||0)%topics.length]
 let query=new URLSearchParams({action:'query',format:'json',formatversion:'2',prop:'links',plnamespace:'0',pllimit:'100',redirects:'1',origin:'*',titles:source})
 if(cursor?.more&&cursor.page<=2&&cursor.source===source)query.set('plcontinue',cursor.more)
 const r=await serviceFetch('https://zh.wikipedia.org/w/api.php?'+query,{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(12000)})
 if(!r.ok||Number(r.headers.get('content-length'))>64000)throw Error('無法讀取')
 const text=await r.text()
 if(text.length>64000)throw Error('過大的回應')
 const result=JSON.parse(text),page=result.query?.pages?.[0],set=new Set()
 if(!page||result.error)throw Error('回應無效')
 if(page.missing||!page.links?.length){
  const index=((cursor?.index||0)+1)%topics.length
  if(!cursor?.retry&&topics.length>1)return crawl(topic,base,items,tw,{index,retry:true})
  return {source,words:[],cursor:{index}}
 }
 if(!Array.isArray(page.links))throw Error('無效的連結')
 for(const x of page.links.slice(0,100)){
  if(x.ns!==0||typeof x.title!=='string'||x.title.length>40)continue
  const w=tw(x.title).replace(/\s*[（(][^（()）]+[)）]$/,'').trim()
  if(!/^[\u3400-\u9fffA-Za-z]{2,14}$/.test(w)||/大學|學校|學會|協會|研究院|出版社|研究所|網站|百科|列表|維基|共和國|消歧義|出版社|學家$|中心$|雜誌$|公司$|組織$/.test(w))continue
  if([...fragments].some(f=>w.includes(f))&&w!==source)set.add(w)
 }
 const more=result.continue?.plcontinue
 const next=typeof more==='string'&&more.length<200&&(cursor?.page||0)<2?{index:cursor?.index||0,more,source,page:(cursor?.page||0)+1}:{index:((cursor?.index||0)+1)%topics.length}
 return {source,words:[...set].slice(0,30),cursor:next}
}
