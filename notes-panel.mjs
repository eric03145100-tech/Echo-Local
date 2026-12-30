import {Document,Paragraph,TextRun,Packer} from './vendor.js'
import {sections,register} from './publish.js'
import {taipeiDay,pasted,evidence,groupsFor,propose,ready,selected,calendarText,taskText,noteLines,markdown,eml,composeURI} from './notes-core.mjs'
import {validDate} from './deadlines.mjs'

export function wordFile(lines){
  const children=lines.map(([k,t])=>{
    const [size,color]=({title:[36,'163B3D'],meta:[20,'536665'],h:[26,'096355'],body:[23,'24383A']})[k]
    return new Paragraph({keepNext:k!=='body',spacing:{before:k==='h'?245:55,after:115,line:350},
      children:[new TextRun({text:t,font:{ascii:'Calibri',eastAsia:'Microsoft JhengHei'},bold:k==='title'||k==='h',color,size})]})
  })
  return Packer.toBlob(new Document({creator:'Echo Local',sections:[{properties:{page:{size:{width:11906,height:16838},margin:{top:1190,bottom:1190,left:1200,right:1200}}},children}]}))
}
function saveFile(file,name,type){
  const a=document.createElement('a')
  a.download=name.replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_')
  const url=URL.createObjectURL(file instanceof Blob?file:new Blob([file],{type}))
  a.href=url;document.body.append(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(url),60000)
}
const examples=[
  {title:'舞台設計｜視線與遮蔽',text:'[00:01:12] 遮蔽的定義是讓觀眾從座位看不到側台或換景動作。\n[00:08:20] 例如從最左側觀眾席看，演員經過側幕時會露出半個肩膀。\n[00:15:36] 先在模型標出台口 → 拉出兩側觀眾視線 → 測試演員通道。\n[00:23:10] 期末報告請在下週四 23:59 前上傳 PDF。\n[00:24:15] 下次上課繳交手寫筆記。\n[00:28:19] 最後一排能看見樓上的掛鐘嗎？'},
  {title:'劇場排練｜第二幕技排',text:'[00:03:16] 第二幕第三場，兩人從 SL 進場，在門口停兩拍。\n[00:06:35] LX 12 等演員放開對手的手再 GO，冷白光用四秒淡出。\n[00:09:08] 音效 SQ 07 接在閘門關上之後，先留半拍安靜。\n[00:11:19] 道具組把信封放回道具桌第二格。\n[00:13:25] 追光要跟到台口還是停在門口？待確認。\n[00:18:32] 明天下午三點集合，從兩人進場開始排練。\n[00:19:40] 燈光組明天 18:00 前繳交修正版燈圖。'}
]
const modes=['課堂筆記','劇場排練']
const node=(tag,cls='',text='')=>{
  const el=document.createElement(tag); el.className=cls; el.textContent=text;return el
}
export function notesPanel(root,session=null,play=null,prefs={}){
  const standalone=!session
  root.className='ena'
  root.innerHTML='<div class="en-head"><label>筆記標題<input data-n="title" maxlength="96" placeholder="課名或排練場次"></label><label>錄音日期 · 台北<input type="date" data-n="day" min="1970-01-01" max="9999-12-30"></label><label>整理方式<select data-n="mode"></select></label></div>'+
  '<p class="en-hint" data-n="origin"></p><div class="en-grid"><div data-n="source" class="en-side"><div class="en-row"><h2>逐字稿</h2><button data-n="clear" type="button">清空</button></div>'+
  '<div class="en-row en-samples"><span>載入範例</span><button data-n="class">課堂</button><button data-n="stage">技排</button></div>'+
  '<textarea data-n="input" rows="13" aria-label="逐字稿" placeholder="每行一筆，可貼入 [00:02:15] 或 [135s] 開頭的原文。"></textarea>'+
  '<div class="en-row"><button data-n="file">開啟文字檔</button><input hidden type="file" data-n="picker" accept=".txt,.json"><button class="en-green" data-n="run">重新整理</button></div>'+
  '<p class="en-hint">可讀 UTF-8 TXT 或 Echo 備份內的 lesson.json。僅在此頁處理，關閉前請先匯出。</p></div>'+
  '<div class="en-work"><div class="en-tabs"><button data-n="n">筆記</button><button data-n="d">截止日</button><button data-n="m">郵件草稿</button></div>'+
  '<div data-n="status" class="en-status" role="status" aria-live="polite"></div>'+
  '<div data-n="notes"><div class="en-row"><strong data-n="stat"></strong><button data-n="toggle">取消全選</button></div><p class="en-hint">勾選要放進文件的原句。已確認的期限會另外列在文件開頭。</p><div data-n="list"></div>'+
  '<div class="en-row en-footer"><button data-n="docx" class="en-green">下載 Word</button><button data-n="md">下載 Markdown</button></div></div>'+
  '<div data-n="dates" hidden><p class="en-hint">逐筆對照原句，填好名稱與時間再勾選。只提到日期時，可自行選擇全天。更正可能在另一段，請回查全文。</p><div data-n="candidates"></div>'+
  '<div class="en-row en-footer"><button data-n="ics" class="en-green" disabled>下載 ICS</button><button data-n="manual">＋ 手動補一筆</button></div>'+
  '<p class="en-hint">定時事件從截止時刻起標示一分鐘。檔案只含名稱、期限、來源編號和時間碼，手動匯入後請確認提醒設定，避免重複匯入。</p></div>'+
  '<div data-n="mail" hidden><p class="en-hint">只帶入已確認的期限。可手動附上選取的原句。收件人留白，請到郵件程式檢查後再寄。</p>'+
  '<label>主旨<input data-n="subject" maxlength="144"></label><label>內文<textarea rows="10" data-n="body"></textarea></label>'+
  '<div class="en-row"><button data-n="insert">附上選取原句</button><button data-n="refresh">重建草稿</button></div>'+
  '<div class="en-row en-footer"><button data-n="copy" class="en-green">複製信件</button><button data-n="eml">下載 EML</button><button data-n="compose">開啟郵件程式</button></div><p class="en-hint" data-n="emailHint"></p></div>'+
  '</div></div>'
  const $=k=>root.querySelector('[data-n="'+k+'"]')
  let rows=[],tasks=[],groups=[],chosen=new Set(),custom='',dirty=false,mailDirty=false,mailStale=false,active=0
  const hint=s=>$('status').textContent=s
  const approved=()=>selected(tasks)
  const groupSelection=()=>groups.map(([name,items])=>[name,items.filter(e=>chosen.has(e.id))])
  const name=()=>$('title').value.trim()||$('mode').value
  const fname=ext=>(name().slice(0,55)+'_'+$('day').value+'.'+ext)
  const report=()=>noteLines({title:name(),date:$('day').value,mode:$('mode').value,groups:groupSelection(),tasks})
  const controls=['n','d','m']
  $('source').hidden=!standalone
  root.classList.toggle('en-full',standalone)
  if(!standalone)$('source').remove()
  const action=(k,fn)=>{$(k).onclick=async()=>{
    try{hint('');await fn()}catch(e){hint(e.message||'未完成，請檢查內容。')}
  }}
  function switchTo(i){
    active=i
    for(let j=0;j<3;j++){
      $(controls[j]).setAttribute('aria-pressed',String(j===i))
      $(['notes','dates','mail'][j]).hidden=i!==j
    }
    if(i===2&&!mailDirty)buildMail()
    if(i===2&&mailStale)hint('筆記或期限已更動。已保留舊草稿，請重建或重新核對內容。')
  }
  controls.forEach((k,i)=>action(k,()=>switchTo(i)))
  function counts(){
    const n=approved().length
    $('stat').textContent='已選 '+chosen.size+' / '+rows.length+' 筆'
    $('toggle').textContent=chosen.size===rows.length?'取消全選':'全部選取'
    $('toggle').disabled=!rows.length
    $('ics').disabled=!n;$('ics').textContent='下載 ICS（'+n+'）'
    $('d').textContent='截止日 · '+n+'/'+tasks.length
    $('insert').disabled=!chosen.size
    $('docx').disabled=$('md').disabled=!(chosen.size||n)
  }
  function changed(){
    counts()
    if(active===2&&!mailDirty)buildMail()
    if(mailDirty){mailStale=true;hint('保留你編輯的草稿。內容有變動，請核對或重建草稿。')}
  }
  function notes(){
    const mode=$('mode').value
    groups=groupsFor(rows,mode,modes.includes(mode)?[]:sections(mode,rows))
    const list=$('list');list.replaceChildren()
    if(!rows.length)list.append(node('p','en-hint','尚無可用文字。請先加入手記或逐字稿。'))
    for(const [label,items] of groups){
      list.append(node('h3','',label))
      for(const e of items){
        const div=node('div','en-entry'),box=node('input'),row=node('label')
        box.type='checkbox';box.checked=chosen.has(e.id)
        box.onchange=()=>{if(box.checked)chosen.add(e.id);else chosen.delete(e.id);changed()}
        const stamp=node('span','en-time',e.ref+(e.done?'　已完成':''))
        row.append(box,stamp,node('span','en-text',e.text));div.append(row)
        if(play&&e.t!=null){
          const b=node('button','en-listen','播放／暫停')
          b.onclick=()=>Promise.resolve(play(e.t)).catch(()=>hint('無法回聽，請確認原音。'))
          div.append(b)
        }
        list.append(div)
      }
    }
    counts()
  }
  action('toggle',()=>{chosen=chosen.size===rows.length?new Set():new Set(rows.map(e=>e.id));notes();changed()})
  function card(t){
    const div=node('div','en-card')
    div.innerHTML='<div class="en-time"></div><blockquote></blockquote><p class="en-hint"></p><label>行事曆顯示名稱<input type="text" maxlength="96" placeholder="例如  舞台設計期末報告"></label>'+
      '<div class="en-date"><label>日期<input type="date" min="1970-01-01" max="9999-12-30"></label><label>台北時間<input type="time"></label><label class="en-check"><input type="checkbox">全天</label></div>'+
      '<label class="en-check"><input type="checkbox">我已核對，加入匯出清單</label>'
    div.querySelector('.en-time').textContent=t.ref
    div.querySelector('blockquote').textContent=t.quote
    const reason=div.querySelector('p');reason.textContent=t.reason
    if(play&&t.t!=null){
      const listen=node('button','en-listen','播放／暫停')
      listen.onclick=()=>Promise.resolve(play(t.t)).catch(()=>hint('無法回聽，請確認原音。'))
      reason.before(listen)
    }
    const [title,day,time,all,ok]=div.querySelectorAll('input')
    title.value=t.title;day.value=t.date;time.value=t.time;all.checked=t.allDay;time.disabled=t.allDay
    ok.disabled=!ready(t);ok.checked=t.approved
    function edit(){
      if(all.checked)time.value=''
      time.disabled=all.checked
      Object.assign(t,{date:day.value,time:time.value,allDay:all.checked,title:title.value.trim(),approved:false})
      ok.checked=false;ok.disabled=!ready(t);div.classList.remove('en-ok')
      reason.textContent=ready(t)?'請再核對名稱與時間，然後勾選。':t.reason+'。請填名稱、日期，並指定時刻或選全天。'
      changed()
    }
    for(const i of [title,day,time,all])i.oninput=edit
    ok.onchange=()=>{t.approved=ready(t)&&ok.checked;ok.checked=t.approved;div.classList.toggle('en-ok',t.approved);changed()}
    return div
  }
  function dates(){
    const container=$('candidates')
    container.replaceChildren(...tasks.map(card))
    if(!tasks.length)container.append(node('p','en-hint','未找到明確交件指令，仍可手動補上。'))
    counts()
  }
  action('manual',()=>{
    if(!tasks.length)$('candidates').replaceChildren()
    const t={title:'',date:'',time:'',reason:'請依課程公告填寫',quote:'手動補登',ref:'手動',key:'manual-'+Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-'),allDay:false,approved:false}
    tasks.push(t);const el=card(t);$('candidates').append(el);el.querySelector('input').focus();counts()
  })
  function buildMail(){
    const stage=$('mode').value===modes[1]
    const a=approved().map(t=>'• '+taskText(t))
    $('subject').value=name()+(stage?'｜排練後續確認':'｜課堂事項確認')
    $('body').value=[stage?'大家好，':'老師您好，','',stage?'這次排練後，想再和大家核對以下事項。':'我想核對一下這次課堂的繳交要求。','',
      ...(a.length?a:['（請補上想確認的事項）']),'',stage?'如果分工或時間有變動，請再告訴我，謝謝大家。':'請問這樣理解正確嗎？謝謝老師！'].join('\n')
    mailDirty=mailStale=false;mailHint()
  }
  function mailHint(){
    const available=!window.EchoFiles&&!!composeURI($('subject').value,$('body').value)
    $('compose').disabled=!available
    $('emailHint').textContent=(available?'開啟郵件程式會交出上方主旨與內文。':'草稿過長、空白或裝置無法開啟寫信視窗，可改用複製。')+'EML 在部分程式只供閱讀，不會直接存入 Gmail。'
  }
  for(const k of ['subject','body'])$(k).oninput=()=>{mailDirty=true;mailHint()}
  action('refresh',()=>{if(!mailDirty||confirm('要用最新的已核對期限重建信件嗎？目前編輯的內文將被替換。'))buildMail()})
  action('insert',()=>{
    const data=groupSelection().filter(([,a])=>a.length).map(([h,a])=>h+'\n'+a.map(e=>'• '+e.ref+'　'+e.text).join('\n'))
    $('body').value+='\n\n'+data.join('\n\n');mailDirty=true;mailHint();hint('已附上 '+chosen.size+' 筆原句，請檢查是否含有私人資訊。')
  })
  function reviewMail(){
    if(!mailStale)return true
    if(!confirm('原筆記或期限已更改，正在使用的是舊草稿。已核對此版本並繼續嗎？'))return false
    mailStale=false
    return true
  }
  action('copy',async()=>{
    if(!reviewMail())return
    const str='主旨：'+$('subject').value+'\n\n'+$('body').value
    try{await navigator.clipboard.writeText(str);hint('已複製主旨及內文。')}
    catch{
      const field=node('textarea');root.append(field);field.value=str;field.select()
      let copied=false;try{copied=document.execCommand('copy')}catch{}
      field.remove();if(!copied)$('body').select()
      hint(copied?'已複製主旨及內文。':'瀏覽器限制複製，請手動複製上方主旨和內文。')
    }
  })
  action('compose',()=>{const u=composeURI($('subject').value,$('body').value);if(u&&!window.EchoFiles&&reviewMail()&&confirm('將畫面上的主旨及內文交給預設郵件程式？收件人留白，仍須自行寄出。'))location.href=u})
  action('eml',()=>reviewMail()&&saveFile(eml($('subject').value,$('body').value),fname('eml'),'message/rfc822'))
  action('ics',()=>saveFile(calendarText(tasks),fname('ics'),'text/calendar;charset=utf-8'))
  action('md',()=>saveFile(markdown(report()),fname('md'),'text/markdown;charset=utf-8'))
  action('docx',async()=>{const file=fname('docx');saveFile(await wordFile(report()),file)})
  function resetTasks(){
    tasks=propose(rows,$('day').value);dates();changed()
  }
  function origin(msg){$('origin').textContent=msg+'　匯入舊檔請核對實際錄音日。改日期會重算並取消先前確認。'}
  function setRows(s,label,mode){
    if(!Array.isArray(s?.events))throw Error('請選擇 Echo 的 lesson.json。')
    const data=evidence(s.events)
    const list=[...modes]
    custom=''
    if(typeof s.template==='string'&&/^(自訂|技能) · /.test(s.template)&&Array.isArray(s.templateSections)&&s.templateSections.every(x=>typeof x==='string'&&x.length<=32)){
      custom=s.template;register(custom,s.templateSections);list.push(custom)
    }
    if(!custom){
      if(['舞台與燈光','設計評圖','戲劇文本','考前複習','專案會議','小組討論','一般筆記'].includes(s.template)){
        custom=s.template;list.push(custom)
      }
    }
    const addLayout=(label,headings)=>{
      if(typeof label!=='string'||!/^(自訂|技能) · .{1,40}$/.test(label)||list.includes(label))return
      if(!Array.isArray(headings)||!headings.length||!headings.every(x=>typeof x==='string'&&x.trim()&&x.length<=32))return
      register(label,headings)
      list.push(label)
    }
    if(Array.isArray(prefs.templates))for(const item of prefs.templates)addLayout(item?.key,item?.names)
    if(Array.isArray(prefs.skills))for(const item of prefs.skills){
      if(item?.type==='整理'&&typeof item.name==='string')addLayout('技能 · '+item.name,item.names)
    }
    $('mode').replaceChildren(...list.map(n=>new Option(n,n)))
    $('mode').value=mode||custom||(s.template==='排練筆記'?modes[1]:modes[0])
    $('title').value=String(s.title||s.course||'').slice(0,96)
    $('day').value=taipeiDay(s.created)
    rows=data;chosen=new Set(rows.map(e=>e.id));mailDirty=dirty=false
    origin(label+' · 可用 '+rows.length+' 筆，共 '+s.events.length+' 筆。')
    switchTo(0);notes();resetTasks();buildMail()
    root.classList.remove('en-stale');root.querySelector('.en-work').inert=false;hint('')
  }
  $('day').onchange=()=>{resetTasks();hint('錄音日期已更新。請重新檢查每一筆期限。'+(mailDirty?'草稿仍保留舊內容。':''))}
  $('title').oninput=changed
  $('mode').onchange=()=>{notes();changed()}
  if(standalone){
    function permitted(){return !(dirty||mailDirty||tasks.some(t=>t.title||t.approved))||confirm('載入新內容會清除目前的核對與草稿，繼續嗎？')}
    function sample(i){
      const s=examples[i];$('input').value=s.text
      setRows({title:s.title,created:Date.parse('2026-12-30T02:00:00Z'),events:pasted(s.text)},'虛構範例',modes[i])
    }
    for(const [i,key] of ['class','stage'].entries())action(key,()=>{if(permitted())sample(i)})
    action('clear',()=>{
      if(!permitted())return
      $('input').value='';setRows({events:[],created:Date.now()},'空白筆記');$('input').focus()
    })
    $('input').oninput=()=>{
      if(!dirty&&examples.some(x=>x.title===$('title').value)&&!examples.some(x=>x.text===$('input').value)){
        $('title').value=''
        if($('day').value==='2026-12-30')$('day').value=''
      }
      dirty=true;root.classList.add('en-stale')
      root.querySelector('.en-work').inert=true
      origin('文字已變更，請按「重新整理」後再匯出。')
    }
    action('run',()=>{
      if(!validDate($('day').value)){$('origin').textContent='請先填寫錄音日期，再按重新整理。';$('day').focus();return}
      if((mailDirty||tasks.some(t=>t.approved||t.title))&&!confirm('重新整理會清除已修改的期限與信件，確定要繼續？'))return
      const next=pasted($('input').value)
      if(!next.length){$('origin').textContent='請貼上逐字稿或選擇範例。';return}
      rows=evidence(next);chosen=new Set(rows.map(e=>e.id));mailDirty=dirty=false
      root.classList.remove('en-stale');root.querySelector('.en-work').inert=false
      origin('文字輸入 · '+rows.length+' 筆。');switchTo(0);notes();resetTasks();buildMail();hint('')
    })
    action('file',()=>$('picker').click())
    $('picker').onchange=async()=>{
      const f=$('picker').files[0];$('picker').value=''
      if(!f||!permitted())return
      try{
        const isJson=/\.json$/i.test(f.name)
        if(f.size>(isJson?32:2)*1024*1024)throw Error('TXT 上限 2 MB，JSON 上限 32 MB。可先擷取需要的段落。')
        const text=await f.text(),data=isJson?JSON.parse(text):{title:f.name.replace(/\.txt$/i,''),events:pasted(text)}
        setRows(data,isJson?'Echo 單篇備份':'文字匯入，請補錄音日期')
        $('input').value=rows.map(e=>(e.t==null?'':'['+e.t+'s] ')+e.text).join('\n')
        if(isJson)hint('保留 Echo 原始編號。重新整理文字後會改依每行編號。')
      }catch(e){$('origin').textContent='讀取失敗。'+(e instanceof SyntaxError?'請確認 JSON 格式。':e.message)}
    }
    sample(0)
  }else setRows(session,'本篇紀錄')
  return ()=>root.replaceChildren()
}
