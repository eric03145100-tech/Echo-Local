import {scope} from './academics.js'
import {quickAnswer,keywords,relevant} from './assistant.js'
import {mountNetwork,networkOn} from './network.js'
import {affinity} from './adapt.js'
import {personal} from './personal.js'
import {mount,answerAI,vote,useExtracts,usingOpen} from './models.js'
import MiniSearch from './minisearch.js'
import {sections,register} from './publish.js'
const $=k=>document.getElementById(k)
const tokenize=t=>(t.toLowerCase().match(/[a-z0-9]+|[一-龥]+/g)||[]).flatMap(x=>/^[a-z0-9]/.test(x)||x.length===1?[x]:Array.from(x.slice(1),(_,i)=>x.slice(i,i+2)))
export async function chat({terms,docs,current,get,put,filename,clock,template,folder,addNote,close,learn,open}){
 let root=$('chat'),state=null,skills=await get('commands5')||[],model,previous='',reply='',stopped
 const base=['建立技能','新增模板','技能','刪除技能','範本','摘要','待辦','比較','提問','取消','新增筆記','新增資料夾','學習']
 root.innerHTML='<div class="row"><button id="libBack">‹ 檔案</button><button id="netChat"></button><button id="mode6"></button></div><div class="row" id="chatOptions"><select id="kind10" aria-label="提問方式"><option value="notes">問筆記</option><option value="general">一般問答</option></select><select id="scope" class="grow" aria-label="資料範圍"><option value="all">全部檔案</option><option value="this">這份錄音</option></select><small id="privacy10" hidden></small><select id="engine5" aria-label="回答方式"><option value="find">原文回答</option><option value="ai">E5 語意問答</option></select></div><div id="thread" role="log"></div><div id="quick"></div><div class="row"><input class="grow" aria-label="輸入問題" autocomplete="off" id="chatInput" maxlength="1200" placeholder="提問，或輸入 / 呼叫技能"><button class="primary" id="send5">送出</button></div>'
 mount($('mode6'));mountNetwork($('netChat'))
 const kind=$('kind10'),general=()=>kind.value==='general'
 function updateKind(){
  $('scope').hidden=general()
  $('engine5').hidden=general()||!useExtracts()
  $('privacy10').hidden=!general()
  $('privacy10').textContent=usingOpen()?'裝置端生成，不讀取筆記':networkOn()?'只問這一題，不附帶檔案。沒有即時搜尋。':'限本機操作說明、中英詞庫'
  input.placeholder=general()?'輸入一般問題':'問筆記，或輸入 / 呼叫技能'
  chips()
 }
 const thread=$('thread'),input=$('chatInput'),btn=$('send5')
 for(let f of new Set(docs.map(r=>r.folder).filter(Boolean)))$('scope').add(new Option(f,'f'+f))
 const scope=()=>docs.filter(r=>$('scope').value==='all'||($('scope').value==='this'?current.id===r.id:'f'+r.folder===$('scope').value))
 function show(text,mine=false){
  const el=document.createElement('div');el.className=mine?'user5':'bot5';el.textContent=text;thread.append(el);thread.scrollTop=thread.scrollHeight;return el
 }
 function chips(){
  $('quick').replaceChildren()
  if(general()){
   if(networkOn()){
    const web=document.createElement('button')
    web.textContent='使用聊天訂閱 ↗'
    web.onclick=()=>{
     const d=document.createElement('dialog')
     d.className='modelPanel'
     d.innerHTML='<h2>使用原本的聊天訂閱</h2><p>可複製下方文字，前往官方網站登入、選模型並貼上。Echo 不會代傳內容，也不會讀取對話或訂閱權限。</p><textarea rows="4" aria-label="要複製的問題"></textarea><button>複製問題</button><p></p><div class="row"><a href="https://chatgpt.com/">ChatGPT ↗</a><a href="https://gemini.google.com/">Gemini ↗</a><a href="https://claude.ai/">Claude ↗</a></div><button>關閉</button>'
     for(const a of d.querySelectorAll('a')){a.target='_blank';a.rel='noopener noreferrer'}
     const text=d.querySelector('textarea');text.value=input.value
     d.querySelector('button').onclick=async e=>{
      try{await navigator.clipboard.writeText(text.value);e.target.textContent='已複製'}catch{text.select();e.target.textContent='請手動複製'}
     }
     d.lastElementChild.onclick=()=>d.close();d.onclose=()=>d.remove()
     document.body.append(d);d.showModal()
    }
    $('quick').append(web)
   }
   for(const q of ['你能做什麼？','怎麼備份錄音？','人力資源的英文怎麼說？']){
    const b=document.createElement('button');b.textContent=q;b.onclick=()=>{input.value=q;run()};$('quick').append(b)
   }
   return
  }
  let names=input.value.startsWith('/')?[...base,...skills.map(x=>x.name)].filter(n=>('/'+n).startsWith(input.value)):state?['取消']:['建立技能','新增模板','摘要','待辦',...skills.map(x=>x.name)]
  for(let n of names){let b=document.createElement('button');b.textContent='/'+n;b.onclick=()=>{input.value='/'+n;if(['新增筆記','新增資料夾','提問','刪除技能'].includes(n)){input.value+=' ';input.focus()}else run()};$('quick').append(b)}
 }
 function search(q){
  const list=scope().flatMap(r=>r.events.filter(e=>e.text&&!e.unknown&&!e.speakerAuto).map(e=>({id:r.id+e.id,text:e.text,title:filename(r),e,r})))
  if(!list.length)return []
  const clean=keywords(q)
  if(!clean)return []
  const index=new MiniSearch({fields:['text'],tokenize})
  index.addAll(list)
  let byId=new Map(list.map(r=>[r.id,r]))
  return index.search(clean,{boost:{text:3}}).slice(0,30).map(x=>{
   const row=byId.get(x.id)
   return {row,score:x.score*(1+.18*affinity(row.e.text,personal(scope(row.r))))}
  }).filter(x=>relevant(q,x.row.text)).sort((a,b)=>b.score-a.score).slice(0,6).map(x=>x.row)
 }
 function cite(row){return filename(row.r)+' ｜ '+clock(row.e.t)+'　'+row.e.text.slice(0,340)}
 function trainPrompt(q){
  let parts=q.split(/[：:]/),label=parts.length>1?parts.shift():'';let text=parts.join('、').split(/分成|分為|包括|包含|列出|整理成|需要/).pop()
  let names=text.split(/[、，,；;\n／/]|以及|還有|與|和/).map(x=>x.trim().replace(/[。！]$/,'').slice(0,32)).filter(Boolean).slice(0,10)
  return {label:(label||'自訂講義').replace(/^(幫我|請|新增|建立|一個|模板|範本|叫做|叫|名為|的|\s)+/g,'').trim().slice(0,24)||'自訂講義',names}
 }
 async function generate(task,q,sources){
  if(!sources)return show('不清楚')
  if($('engine5').hidden){
   model?.terminate();model=null
   const status=show('正在準備回答…')
   const r=await answerAI(task==='根據原文回答'?'問答':'整理',task+' '+q,sources)
   status.textContent=[...(r.log||[]),r.answer?r.label+'\n'+r.answer+'\n\n來源':'本機原文',sources].join('\n')
   vote(thread,r);return
  }
  if($('engine5').value!=='ai'||!q)return show(sources)
  if(!localStorage.e5accepted){
   if(!confirm('本機執行開源 Multilingual E5，首次載入約 136 MB，以語意比對找出最符合的原句。錄音與提問不會傳給模型網站。繼續？'))return show(sources)
   localStorage.e5accepted='yes'
  }
  const msg=show('正在載入本機模型…')
  try{
   model??=new Worker('./qa-worker.js',{type:'module'})
   let answer=await new Promise((ok,no)=>{
    const timer=setTimeout(()=>no(Error('timeout')),300000)
    stopped=()=>{clearTimeout(timer);no(Error('cancel'))}
    model.onmessage=({data:d})=>{
     if(d.progress!=null){msg.textContent='模型下載中 '+d.progress+'%';return}
     clearTimeout(timer);if(d.error)no(Error(d.error));else ok(d.answer)
    }
    model.onerror=stopped;model.postMessage({task,query:q,sources,weights:personal(scope(current))})
   })
   msg.textContent='E5 最相符原文\n'+answer+'\n\n來源\n'+sources
  }catch{model?.terminate();model=null;msg.textContent='模型未能完成，顯示可核對原文。\n'+sources}
  finally{stopped=null;thread.scrollTop=thread.scrollHeight}
 }
 async function run(){
  let q=input.value.trim();if(!q||btn.disabled)return
  input.value='';btn.disabled=true;kind.disabled=true;$('mode6').disabled=true;show(q,true)
  try{
   if(general()){
    const local=usingOpen()?'':quickAnswer(q,terms)
    if(local)return show(local)
    if(!networkOn()&&!usingOpen())return show('不清楚。點上方 AI 選擇內建開源模型，或切到「問筆記」查課堂內容。')
    model?.terminate();model=null
    const status=show('正在準備一般問答…')
    const result=await answerAI('一般問答',q,'')
    status.textContent=[...(result.log||[]),result.answer?result.label+' · 一般問答\n'+result.answer:'不清楚。'].join('\n')
    vote(thread,result);return
   }
   if(q==='/取消'){state=null;return show('已取消。')}
   if(state){
    if(state.step==='name'){
     const name=q.replace(/^\//,'')
     if(!/^[\p{L}\d_-]{1,24}$/u.test(name)||base.includes(name)||skills.some(x=>x.name===name))return show('名稱已使用或含空白，請換個短名稱。')
     state={name,step:'task'};return show('希望 /'+name+' 幫你做什麼？例如「整理評圖意見與待修改尺寸」。')
    }
    if(state.step==='task'){state.task=q;state.step='format';return show('要分成哪些章節？用頓號分開，例如「設計構想、老師建議、修改尺寸」。也可以只輸入「待辦」、「比較」或「搜尋」。')}
    if(state.step==='format'){
     state.names=trainPrompt(q).names;state.type=['待辦','比較','搜尋'].includes(q)?q:'整理'
     if(!state.names.length)return show('至少輸入一個章節。')
     state.step='confirm';return show('/'+state.name+'　'+state.task+'\n'+state.names.join('、')+'\n執行時依上方範圍處理。輸入「儲存」完成，或重新輸入章節。')
    }
    if(state.step==='confirm'){
     if(!/^(儲存|保存|確認|好|確定)$/.test(q)){state.names=trainPrompt(q).names;return show('改為 '+state.names.join('、')+'，輸入「儲存」完成。')}
     if(!state.names.length)return show('請先輸入章節。')
     let skill={...state};delete skill.step;skills.push(skill);await put('commands5',skills)
     state=null;return show('已儲存在這台裝置。輸入 /'+skill.name+' 即可使用。')
    }
    if(state.step==='prompt'){state=null;q='/新增模板 '+q}
   }
   if(/^(幫我|請)?(新增|建立|製作|生成).{0,8}(模板|範本)/.test(q))q='/新增模板 '+q
   let [,cmd,arg='']=q.match(/^\/([^\s]+)(?:\s+([\s\S]*))?$/)||[null,'提問',q]
   if(cmd==='建立技能'){state={step:'name'};return show('技能創造器｜要用什麼斜線指令？例如「課後複習」。')}
   if(cmd==='技能'||q==='/')return show([...base,...skills.map(x=>x.name)].map(x=>'/'+x).join('　'))
   if(cmd==='刪除技能'){let name=arg.replace(/^\//,'');if(!skills.some(x=>x.name===name))return show('找不到此自訂技能。');if(confirm('移除 /'+name+'？')){skills=skills.filter(x=>x.name!==name);await put('commands5',skills);show('已移除。')}return}
   if(['範本','新增模板'].includes(cmd)){
    if(!arg){state={step:'prompt'};return show('描述你要的模板，例如「課堂筆記：本週重點、作業要求、繳交期限」。')}
    let {label,names}=trainPrompt(arg)
    if(names.length<2){state={step:'prompt'};return show('請列出至少兩個章節，例如「會議：討論事項、決議、分工」。')}
    const key='自訂 · '+label
    if(!confirm('建立並套用「'+key+'」？\n'+names.join(' / ')))return
    await template(key,names);return show('已套用 '+key+'。到「講義」輸出，或用 /摘要 看結果。')
   }
   if(cmd==='學習')return show(await learn())
   if(cmd==='新增筆記'||cmd==='新增資料夾'){
    if(!arg)return show('請在指令後加上內容。')
    if(cmd==='新增資料夾')await folder(arg);else await addNote(arg)
    return show('已新增 '+arg)
   }
   let skill=skills.find(x=>x.name===cmd)
   if(!skill&&!['提問','摘要','比較','待辦'].includes(cmd))return show('找不到指令，輸入 /技能 查看。')
   let mode=skill?.type||cmd,rows=scope().flatMap(r=>r.events.filter(e=>e.text&&!e.unknown&&!e.speakerAuto).map(e=>({r,e})))
   if(mode==='提問'||mode==='搜尋'){
    const query=arg||skill?.task||''
    const result=search(query)
    previous=query;reply=result.map(cite).join('\n')
    await generate(skill?.task||'根據原文回答',previous,reply)
    for(const row of result.slice(0,3)){let b=document.createElement('button');b.textContent='回查 '+filename(row.r)+' '+clock(row.e.t);b.onclick=()=>open(row.r,row.e);thread.append(b)}
    thread.scrollTop=thread.scrollHeight;return
   }
   if(arg)rows=rows.filter(x=>(x.e.text+filename(x.r)).includes(arg))
   if(!rows.length)return show('不清楚')
   let source
   if(mode==='待辦')source=rows.filter(x=>/繳交|作業|截止|負責|下週|下次|修改|調整|待辦|必須|需要/.test(x.e.text)).slice(0,20).map(x=>'□ '+cite(x)).join('\n')
   else if(mode==='比較')source=scope().map(r=>rows.filter(x=>x.r===r).slice(0,4).map(cite).join('\n')).filter(Boolean).join('\n\n')
   else{
    let kind=current.template
    if(skill){kind='技能 · '+skill.name;register(kind,skill.names)}
    let index=new Map(rows.map(x=>[x.e,x]))
    source=sections(kind,rows.map(x=>x.e)).map(([name,events])=>name+'\n'+(events.slice(0,6).map(e=>cite(index.get(e))).join('\n')||'不清楚')).join('\n\n')
    if(!sections(kind,rows.map(x=>x.e)).some(x=>x[1].length))source+='\n\n可查原文\n'+rows.slice(0,4).map(cite).join('\n')
   }
   await generate(skill?.task||cmd,arg,source)
  }catch(e){show('處理未完成。'+e.message)}
  finally{btn.disabled=false;kind.disabled=false;if(!root.contains(btn))return;$('mode6').disabled=false;chips();thread.scrollTop=thread.scrollHeight}
 }
 btn.onclick=run;input.oninput=chips;input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)run()}
 $('engine5').value=localStorage.echoQaMode||'find'
 $('engine5').onchange=()=>localStorage.echoQaMode=$('engine5').value
 $('libBack').onclick=close
 kind.onchange=()=>{
  state=null;input.value='';updateKind()
  show(general()?'一般問答只看這一題。點上方 AI 就能選千問或 DeepSeek。':'我會依照選擇的檔案範圍找原文。查不到就回答「不清楚」。')
 }
 window.addEventListener('echo-network',updateKind)
 window.addEventListener('echo-model',updateKind)
 updateKind()
 show('可以問我「這週的作業什麼時候交？」或點 /待辦 找作業。點上方 AI 可選千問或 DeepSeek。切換到「一般問答」就能問其他問題。')
 return ()=>{window.removeEventListener('echo-network',updateKind);window.removeEventListener('echo-model',updateKind);stopped?.();model?.terminate()}
}
