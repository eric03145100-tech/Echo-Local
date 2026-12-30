async function classifyNote(text){
 const {suggestLabel}=await import('./models.js')
 return suggestLabel(text)
}
// These are note labels, independent of the folder and of the speech vocabulary.
const fold=s=>s.normalize('NFKC').trim().toLowerCase().replaceAll('臺','台')
const general='不分領域'
export function tagsOf(values){
 const out=[], seen=new Set()
 if(!Array.isArray(values))return out
 for(const v of values){
  if(typeof v!=='string')continue
  const name=v.normalize('NFKC').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/gu,' ').trim().replace(/^#+/,'').trim().replace(/\s+/gu,' ')
  if(!name||[...name].length>24||seen.has(fold(name)))continue
  out.push(name);seen.add(fold(name))
  if(out.length===20)break
 }
 return out
}
export function fileLabels(d,fields){
 const name=d.field!==general&&Object.hasOwn(fields,d.field)?fields[d.field]:''
 return [...new Set([d.course,d.campus,name,...tagsOf(d.tags).map(t=>'#'+t)].filter(t=>typeof t==='string'&&t))].join(' · ')
}
export function fileMatch(d,q,title,fields){
 q=fold(q)
 if(q.startsWith('#'))return tagsOf(d.tags).some(t=>fold(t).includes(q.slice(1).trim()))
 return !q||fold(title).includes(q)||fold(fileLabels(d,fields)).includes(q)||d.events.some(e=>fold(e.text||'').includes(q))
}
export function eligible(d){
 return (!d.field||d.field===general)&&!d.course&&!d.campus&&d.subjectOrigin!=='manual'
}
// Match the longest term at each position. Repeated phrases and nested terms
// such as 微積分 / 積分 count once. No note content leaves this module.
export function createAdvisor(targets,convert=s=>s){
 const norm=s=>fold(s).replace(/\s/g,'')
 const terms=new Map(),first=new Map()
 const rows=targets.map(({course,field,items})=>{
  const words=[...new Set(items.map(norm).filter(w=>w.length>=2))]
  for(const w of words)terms.set(w,(terms.get(w)||0)+1)
  return {course,field,name:norm(course),words}
 })
 for(const w of new Set([...terms.keys(),...rows.map(r=>r.name)])){
  if(!w)continue
  if(!first.has(w[0]))first.set(w[0],[])
  first.get(w[0]).push(w)
 }
 for(const choices of first.values())choices.sort((a,b)=>b.length-a.length)
 function hits(text){
  const seen=new Set()
  for(let i=0;i<text.length;){
   const w=first.get(text[i])?.find(t=>text.startsWith(t,i))
   if(w){seen.add(w);i+=w.length}else i++
  }
  return seen
 }
 let prior,answer
 return d=>{
  const title=String(d.title||'').slice(0,200)
  const notes=[],voice=[]
  for(const e of d.events||[]){
   if(e.unknown||e.asset||e.speakerAuto||e.ocr||!e.text)continue
   if(['錄音初稿','精轉','逐字稿'].includes(e.kind))voice.push(e.text)
   if(['手記','重點'].includes(e.kind))notes.push(e.text)
  }
  const speech=voice.join('\n')
  const sample=[title,notes.join('\n').slice(0,20000),speech.length<=50000?speech:speech.slice(0,25000)+'\n'+speech.slice(-25000)]
  const key=JSON.stringify(sample)
  if(prior===key)return answer
  const [head,...body]=sample.map(t=>fold(convert(t)).replace(/[ \t]+/g,''))
  const found=hits([head,...body].join('\n')),header=hits(head)
  const matches=[]
  for(const row of rows){
   const named=found.has(row.name),inTitle=header.has(row.name)
   const words=row.words.filter(w=>w!==row.name&&found.has(w))
   if(!named&&words.length<2)continue
   const distinct=words.filter(w=>terms.get(w)===1).length
   const score=(inTitle?7:named?4:0)+words.length+distinct
   matches.push({field:row.field,course:row.course,words,score,distinct,inTitle,named})
  }
  matches.sort((a,b)=>b.score-a.score)
  const top=matches[0],other=matches[1]
  prior=key;answer=null
  if(!top||other&&top.score===other.score)return null
  // Require corroboration, a clear margin, and no conflicting subject title.
  const decisive=!other||top.score-other.score>=3
  const enough=top.inTitle&&top.words.length>=1||top.named&&top.words.length>=2||top.words.length>=3&&top.distinct>=2
  const auto=!!(decisive&&enough&&top.field!=='m99999'&&!matches.slice(1).some(x=>x.inTitle))
  return answer={field:top.field,course:top.course,auto,words:top.words.slice(0,3)}
 }
}
export function mountTags({anchor,doc,school,student,active,save,say}){
 const box=document.createElement('div')
 box.id='lessonMeta'
 box.innerHTML='<div class="metaRow" id="subjectRow"></div><div class="metaRow" id="tagRow"></div><form class="metaRow" hidden><input id="tagEntry" aria-label="新增標籤" placeholder="例如 期中考、報告" autocomplete="off"><button class="primary">加入</button><button type="button">取消</button></form><small class="metaHint" role="status" hidden></small>'
 anchor.after(box)
 const [line,row,form,alert]=box.children,input=form.querySelector('input')
 let current
 function button(parent,label,action){
  const b=document.createElement('button')
  b.type='button';b.textContent=label;b.onclick=action;parent.append(b);return b
 }
 function close(){form.hidden=true;input.value='';alert.hidden=true}
 function problem(text){alert.textContent=text;alert.hidden=false;input.focus()}
 form.lastElementChild.onclick=close
 input.onkeydown=e=>{if(e.key==='Escape')close()}
 form.onsubmit=e=>{
  e.preventDefault()
  const items=input.value.split(/[,，、\n]+/).filter(x=>x.trim())
  if(!items.length||items.some(t=>!tagsOf([t]).length))return problem('請輸入 1 至 24 字的標籤。')
  const d=doc(),next=tagsOf([...d.tags,...items])
  if(items.some(t=>!next.some(x=>fold(x)===fold(tagsOf([t])[0]))))return problem('每份筆記最多 20 個標籤。')
  if(next.length===d.tags.length)return problem('已加入這個標籤。')
  d.tags=next;close();save();redraw()
 }
 // In mountTags(), before redraw(). Reset with resetTagAdvice() on document change.
 const advice=document.createElement('div')
 advice.className='metaRow'
 advice.innerHTML='<button type="button" id="suggestTag" aria-expanded="false" aria-controls="tagAdvice">AI 建議標籤</button><div id="tagAdvice" class="metaRow" hidden><label class="metaHint" for="tagSample">用這一句判斷（最多 120 字，不修改原文）</label><textarea rows="2" maxlength="120" id="tagSample"></textarea><button type="button" id="proposeTag">產生建議</button><button type="button" id="cancelTagAdvice">取消</button><small class="metaHint" role="status" aria-live="polite" id="tagAdviceStatus"></small><button type="button" class="primary" id="applySuggestedTag" hidden></button></div>'
 form.after(advice)
 const [openAdvice,editor]=advice.children
 const [,sample,propose,cancelAdvice,report,applyAdvice]=editor.children
 sample.style.fontSize='16px'
 editor.style.width='100%'
 let adviceVersion=0,adviceDoc,origin,originalText
 const cleanSentence=s=>typeof s==='string'?s.replace(/\s+/gu,' ').trim():''
 function informative(s){
  const text=cleanSentence(s)
  return /[\p{L}\p{N}]/u.test(text)&&!/^(?:此刻已標記[，,]?請回聽原音|請回聽這個時間點|請回聽原音|不清楚(?:[（(].*[）)])?|無法辨識(?:或無語音)?|無語音|已標記|重點)[。.!！…]*$/u.test(text)
 }
 function usableForTag(e){
  return e&&['手記','逐字稿','錄音初稿','精轉','重點'].includes(e.kind)&&!e.unknown&&!e.speakerAuto&&!e.ai&&!e.asset&&!e.ocr&&informative(e.text)
 }
 function invalidateAdvice(){
  ++adviceVersion
  applyAdvice.hidden=true;applyAdvice.onclick=null
  propose.disabled=!informative(sample.value)
  report.textContent=''
 }
 function resetTagAdvice(){
  editor.hidden=true;openAdvice.hidden=false;openAdvice.setAttribute('aria-expanded','false')
  adviceDoc=origin=originalText=null;sample.value='';invalidateAdvice()
 }
 openAdvice.onclick=()=>{
  if(active())return say('請先結束錄音，再產生建議。')
  adviceDoc=doc()
  const events=adviceDoc.events||[]
  origin=null
  for(let i=events.length-1;i>=0;i--)if(usableForTag(events[i])){origin=events[i];break}
  if(!origin){resetTagAdvice();say('不清楚。請先加一筆手記或逐字稿，再試一次。');return}
  originalText=origin.text
  sample.value=Array.from(cleanSentence(originalText)).slice(0,120).join('')
  invalidateAdvice()
  editor.hidden=false;openAdvice.hidden=true;openAdvice.setAttribute('aria-expanded','true')
  editor.scrollIntoView({block:'nearest'})
 }
 cancelAdvice.onclick=()=>{resetTagAdvice();openAdvice.focus()}
 sample.oninput=invalidateAdvice
 sample.onkeydown=e=>{if(e.key==='Escape')cancelAdvice.click()}
 propose.onclick=async()=>{
  if(active())return say('請先結束錄音，再產生建議。')
  const sentence=cleanSentence(sample.value)
  if(!informative(sentence)||Array.from(sentence).length>120)return
  invalidateAdvice()
  const version=adviceVersion,d=adviceDoc
  function stillValid(){
   if(version!==adviceVersion)return false
   if(!d||d!==doc()||!d.events.includes(origin)||!usableForTag(origin)||origin.text!==originalText||sentence!==cleanSentence(sample.value)){
    resetTagAdvice();return false
   }
   return true
  }
  if(!stillValid())return
  propose.disabled=true;report.textContent='判斷中…'
  try{
   const label=await classifyNote(sentence)
   if(!stillValid())return
   if(!['課堂知識','作業待辦','會議決議'].includes(label)){
    report.textContent='不清楚。請補充內容再試。';return
   }
   function canAdd(){
    const tags=tagsOf(d.tags)
    if(tags.some(t=>fold(t)===fold(label)))report.textContent='已有 #'+label+' 標籤。'
    else if(tags.length>=20)report.textContent='每份筆記最多 20 個標籤。'
    else return true
    applyAdvice.hidden=true;return false
   }
   if(!canAdd())return
   report.textContent='建議標籤'
   applyAdvice.textContent='套用 #'+label
   applyAdvice.hidden=false
   applyAdvice.onclick=()=>{
    if(!stillValid()||!canAdd())return
    d.tags=tagsOf([...(d.tags||[]),label])
    resetTagAdvice();redraw();save()
   }
  }catch(error){
   if(stillValid())report.textContent=error?.message||'暫時無法判斷，請稍後再試。'
  }finally{
   if(version===adviceVersion)propose.disabled=false
  }
 }

 function redraw(){
  const d=doc()
  if(d!==current){current=d;close();resetTagAdvice()}
  line.replaceChildren();row.replaceChildren()
  const label=document.createElement('span');label.className='metaLabel'
  label.textContent=d.course||d.campus||d.field!==general?(d.subjectOrigin==='auto'?'自動分類 · ':'')+school.display(d):'未分類'
  line.append(label)
  if(student()){
   const hint=!active()&&eligible(d)?school.advise(d):null
   if(hint){
    const use=button(line,'套用「'+hint.course+'」',()=>school.choose(hint))
    use.title='本機建議'+(hint.words.length?' · '+hint.words.join('、'):'')
   }
   button(line,(d.course||d.campus||d.field!==general)?'更改科目':'選科目',school.picker)
   if(d.subjectOrigin==='auto')button(line,'取消分類',()=>school.choose({field:general}))
  }
  for(const tag of d.tags){
   const b=button(row,'#'+tag+' ×',()=>{d.tags=d.tags.filter(t=>t!==tag);save();redraw()})
   b.className='fileTag';b.setAttribute('aria-label','移除標籤 '+tag)
  }
  button(row,'＋ 標籤',()=>{form.hidden=false;input.focus()}).id='addTag'
 }
 function finished(){
  const d=doc(),hint=student()&&eligible(d)&&school.advise(d)
  if(hint?.auto)school.choose(hint,'auto')
  else redraw()
 }
 return {redraw,finished}
}
