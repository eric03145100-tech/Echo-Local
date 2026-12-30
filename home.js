// All labels below are static. Course names and excerpts use textContent.
const paths={
 首頁:'M3 10l9-7 9 7v10H3z M10 20v-7h4v7',
 筆記:'M16 4l4 4M3 21l5-1L21 7l-4-4L4 16zM13 21h8',
 教材:'M3 5q5-2 9 1 4-3 9-1v15q-5-2-9 0-4-2-9 0zM12 6v14',
 音檔:'M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4',
 紀錄:'M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11',
 講義:'M5 3h10l4 4v14H5z M14 3v6h5M9 13h6m-6 4h4',
 複習:'M4 15v-4a8 8 0 0 1 16 0v4M4 13h4v7H6a2 2 0 0 1-2-2zm16 0h-4v7h2a2 2 0 0 0 2-2z',
 匯入:'M12 16V3m-5 5 5-5 5 5M4 14v6h16v-6',
 檔案:'M3 6h7l2 2h9v12H3z',備份:'M7 17H6a4 4 0 0 1-1-8 7 7 0 0 1 14 0 4 4 0 0 1-1 8h-1M12 21V11m-3 3 3-3 3 3',
 麥克風:'M9 5a3 3 0 1 1 6 0v6a3 3 0 1 1-6 0z M5 10v1a7 7 0 0 0 14 0v-1M12 18v4',
 待辦:'M3 4h18v16H3z M7 12l3 3 7-7'
}
const icon=k=>'<svg viewBox="0 0 24 24" aria-hidden="true" class="lineIcon"><path d="'+paths[k]+'"/></svg>'
export function home({$,get,keys,doc,load,save,blocked,active,filename,day,clock,say,render,event}){
 $('fallbackLink')?.remove()
 if(new URLSearchParams(location.search).get('audio')==='open')window.echoPanel(3)
 if(new URLSearchParams(location.search).get('models')==='open'){
  import('./models.js').then(({settings})=>settings('local'))
 }
 const header=document.querySelector('header'),setup=$('titleRow').parentElement
 const history=$('history'),deck=$('rec').parentElement
 const station=document.createElement('div');station.id='station';header.after(station);station.append(deck.parentElement,$('syncState'),$('status'))
 deck.parentElement.insertAdjacentHTML('afterend','<div id="nextStep" hidden><span id="nextName"></span><button type="button" id="nextDo" class="primary" aria-live="polite"></button></div>')
 station.insertAdjacentHTML('beforeend','<div id="guideLine"><button type="button" id="guideButton" aria-haspopup="dialog">操作說明</button></div>')
 $('guideLine').prepend($('status'))
 header.querySelector('.logo').insertAdjacentHTML('afterbegin',icon('音檔'))
 header.querySelector('strong').textContent='隨堂筆記 · 1.0'
 history.insertAdjacentHTML('afterbegin',icon('檔案'))
 $('new').title='新建錄音或筆記'
 $('cloud').title='儲存與備份'
 for(const b of $('tabs').children)b.insertAdjacentHTML('afterbegin',icon(b.textContent))
 deck.insertAdjacentHTML('beforeend','<button id="loadAudio" title="匯入影片、錄音、字幕、教材或圖片">'+icon('匯入')+'匯入檔案</button><button id="studyNow">'+icon('複習')+'複習</button>')
 $('loadAudio').onclick=()=>{if(blocked())return say('請先等候目前操作完成。');$('audiofile').click()}
 $('title').placeholder='這堂課叫什麼？可稍後填寫'
 setup.insertAdjacentHTML('afterbegin','<div class="row studyTitle"><h2 class="grow" id="lessonHead">新筆記</h2><button type="button" id="textSync" aria-haspopup="dialog">雙向同步</button></div>')
 $('count').insertAdjacentHTML('beforebegin','<button id="readAlong">'+icon('複習')+'複習</button>')
 $('readAlong').onclick=()=>$('studyNow').click()
 $('add').insertAdjacentHTML('beforebegin','<button id="newTodo">'+icon('待辦')+'待辦</button>')
 $('newTodo').onclick=()=>{
  const value=$('note').value.trim()
  if(!value){$('note').focus();return say('請先寫下要做的事。')}
  $('note').value='';event('待辦',value,'',undefined,{task:true,star:true});say('已加入本堂待辦。')
 }
 setup.insertAdjacentHTML('beforeend','<div id="tasks" hidden><h3>本堂待辦</h3><div></div></div><div id="latest"><div class="row"><h3 class="grow">最近使用</h3><button id="seeAll">全部檔案 ›</button></div><div id="recentRows"></div></div>')
 $('seeAll').onclick=()=>history.click()
 const rows=$('recentRows'),recent=new Map()
 let redraw
 function remember(d){
  if(d.trash||!(d.parts||d.title||d.draft||d.events?.length))recent.delete(d.id)
  else recent.set(d.id,{id:d.id,title:filename(d),day:day(d),length:d.length,updated:d.updated,n:d.events.length})
 }
 function list(){
  rows.replaceChildren()
  const docs=[...recent.values()].sort((a,b)=>b.updated-a.updated).slice(0,4)
  for(const r of docs){
   const b=document.createElement('button')
   b.innerHTML=icon(r.length?'音檔':'筆記')+'<strong></strong><small></small><span aria-hidden="true">›</span>'
   b.querySelector('strong').textContent=r.title
   b.querySelector('small').textContent=r.day.slice(5).replace('-','/')+' · '+(r.length?clock(r.length):r.n+' 筆')
   b.onclick=async()=>{
    if(blocked())return say('請先結束錄音並等候處理完成。')
    if(opening)return
    opening=true
    try{
     if(doc().id!==r.id){
      if(!await save())return
      const d=await get('s'+r.id)
      if(!d||d.trash){recent.delete(r.id);list();return say('找不到這份筆記。')}
      await load(d)
     }
     window.echoPanel(4)
    }finally{opening=false}
   }
   rows.append(b)
  }
  if(!docs.length)rows.textContent='可匯入影片、錄音、字幕、教材或圖片。'
 }
 let opening=false
 async function init(){
  for(const k of await keys())if(/^s[0-9a-f-]{36}$/i.test(k)){
   const d=await get(k)
   if(d&&!recent.has(d.id))remember(d)
  }
  list()
 }
 function changed(d){
  remember(d);clearTimeout(redraw);redraw=setTimeout(list,160)
 }
 function refresh(){
  const d=doc(),has=!!(d.parts||d.events.length)
  $('lessonHead').textContent=has?'這堂課':'新筆記'
  $('loadAudio').hidden=has||active()
  $('flag').hidden=!active()
  $('studyNow').hidden=!has||active()
  $('readAlong').hidden=!has||active()
  const area=$('tasks'),content=area.lastElementChild
  const tasks=d.events.filter(e=>e.task)
  area.hidden=!tasks.length
  area.querySelector('h3').textContent='本堂待辦　'+tasks.filter(e=>e.done).length+' / '+tasks.length
  content.replaceChildren()
  for(const e of tasks){
   const label=document.createElement('label')
   const input=document.createElement('input')
   input.type='checkbox';input.checked=!!e.done
   input.onchange=()=>{e.done=input.checked;save();render()}
   const span=document.createElement('span');span.textContent=e.text
   label.append(input,span);content.append(label)
  }
 }
 init().catch(()=>{rows.textContent='最近筆記讀取失敗，請開啟檔案庫。'})
 return {refresh,changed}
}
