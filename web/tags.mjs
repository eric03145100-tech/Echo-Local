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
 function redraw(){
  const d=doc()
  if(d!==current){current=d;close()}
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
