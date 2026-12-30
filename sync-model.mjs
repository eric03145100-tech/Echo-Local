// The wire format contains selected plain text, never a serialized session.
import {emptyBook,validateBook,versionMap,writeMany,mergeBooks} from './sync-register.mjs'
import {usable} from './lesson.js'
const kinds=new Set(['手記','重點','待辦','錄音初稿','精轉','逐字稿'])
const allowed=e=>!!e&&kinds.has(e.kind)&&!e.img&&!e.asset&&!e.ocr&&!e.speakerAuto&&!e.unknown
const serial=JSON.stringify
const fail=()=>{throw Error('同步資料包含無效的筆記或模板，原檔未變動。')}
const timestamp=t=>t===null||Number.isFinite(t)&&t>=0&&t<31536000
function check(id,value){
  if(id==='title'){
    if(typeof value!=='string'||value.length>1000)fail()
    return value
  }
  if(value===null&&id!=='template')return null
  let x
  try{x=JSON.parse(value)}catch{fail()}
  if(!x||typeof x!=='object')fail()
  if(id==='template'){
    const {name,headings}=x
    if(typeof name!=='string'||!/^(?:自訂 · [^\r\n<>]{1,48}|[\u3400-\u9fff／與]{1,32})$/u.test(name))fail()
    if(name.startsWith('自訂 · ')){
      if(!Array.isArray(headings)||!headings.length||headings.length>10||headings.some(s=>typeof s!=='string'||!s.trim()||s.length>32))fail()
    }else if(headings!==null)fail()
    if(value!==serial({name,headings}))fail()
    return x
  }
  const {kind,text,t,end,star,task,done,subtitle,order}=x
  if(!kinds.has(kind)||typeof text!=='string'||!timestamp(t)||!timestamp(end)||
    (t!=null&&end!=null&&end<t)||![star,task,done,subtitle].every(b=>typeof b==='boolean')||
    !Number.isSafeInteger(order)||order<0||value!==serial({kind,text,t,end,star,task,done,subtitle,order}))fail()
  return x
}
function checkedBook(input){
  const b=validateBook(input)
  if(b.items.length>50002)throw Error('單篇同步最多五萬筆紀錄。')
  const m=versionMap(b)
  if(!m.has('title')||!m.has('template'))fail()
  for(const [id,values] of m)for(const v of values)check(id,v)
  return b
}
function rowValue(e,order){
  return serial({kind:e.kind,text:e.text,t:e.t??null,end:e.end??null,star:!!e.star,task:!!e.task,done:!!e.done,subtitle:!!e.subtitle,order})
}
function projection(doc,prior){
  const fields=new Map()
  fields.set('title',doc.title||'')
  const name=doc.template||'大學講義'
  fields.set('template',serial({name,headings:name.startsWith('自訂 · ')?doc.templateSections:null}))
  let index=0
  const seen=new Set()
  for(const row of doc.events){
    if(seen.has(row.id)||['title','template'].includes(row.id))fail()
    seen.add(row.id)
    const before=prior.get(row.id)?.[0]
    if(!allowed(row)){
      if(before!=null)throw Error('一筆同步文字已轉為其他資料，請先備份並核對。')
      continue
    }
    if(!usable(row)&&before==null)continue
    const order=before!=null?check(row.id,before).order:index
    fields.set(row.id,rowValue(row,order));index++
  }
  return fields
}
function incoming(p){
  if(p?.type!=='echo-text-1'||Object.keys(p).length!==3||!Number.isSafeInteger(p.created)||p.created<0||p.created>=253402300800000)fail()
  return checkedBook(p.book)
}
export function describeValue(id,v){
  const x=check(id,v)
  if(x===null)return '刪除此筆'
  if(id==='title')return '標題　'+(x||'未命名')
  if(id==='template')return [x.name,...(x.headings||[])].join(' · ')
  return [x.kind,x.t==null?'':Math.floor(x.t)+' 秒',x.star?'★':'',x.task?(x.done?'已完成':'待完成'):'',x.text].filter(Boolean).join('　')
}
export function planSync(doc,link=null,packet=null){
  if(!doc||doc.trash||!Array.isArray(doc.events))fail()
  const remote=packet?incoming(packet):null
  const first=!!remote&&!link
  if(first&&(doc.events.length||doc.parts||doc.title||doc.draft))throw Error('這篇尚未配對。請先建立空白筆記，再從另一台裝置接收。')
  if(!packet&&!link&&!doc.events.some(e=>allowed(e)&&usable(e)))throw Error('請先加入可同步的手記、待辦或逐字稿。')
  const actor=link?.actor||crypto.randomUUID()
  const created=link?.created??packet?.created??doc.created
  if(packet&&created!==packet.created)throw Error('錄音來源不符，已停止同步。')
  let local=link?checkedBook(link.book):emptyBook(crypto.randomUUID())
  if(!first){
    const prior=versionMap(local),fields=projection(doc,prior),changes=[]
    for(const [id,value] of fields)if(prior.get(id)?.[0]!==value)changes.push({id,value})
    for(const [id,a] of prior)if(!fields.has(id)&&a[0]!==null)changes.push({id,value:null})
    local=checkedBook(writeMany(local,changes,actor))
  }
  const book=first?remote:remote?mergeBooks(local,remote):local
  const before=versionMap(local),conflicts=[]
  let add=0,edit=0,remove=0,metadata=0
  for(const [id,values] of versionMap(book)){
    const prev=before.get(id)?.[0]
    if(values.length>1){conflicts.push({id,values});continue}
    const [value]=values
    if(value===prev)continue
    if(id==='title'||id==='template'){metadata++;continue}
    if(value===null){if(prev!=null)remove++}
    else if(prev==null)add++
    else edit++
  }
  return {book,actor,created,conflicts,add,edit,remove,metadata,first,source:doc.id,revision:doc.rev}
}
export function completeSync(doc,plan,choices=new Map()){
  if(plan.source!==doc.id||doc.rev!==plan.revision)throw Error('筆記已變動，請重新比對。')
  const changes=plan.conflicts.map(({id,values})=>{
    const value=choices.get(id)
    if(!choices.has(id)||!values.includes(value))throw Error('請逐筆選擇要保留的版本。')
    return {id,value}
  })
  const book=checkedBook(writeMany(plan.book,changes,plan.actor)),m=versionMap(book)
  const packet={type:'echo-text-1',created:plan.created,book}
  incoming(packet)
  if(new TextEncoder().encode(serial(packet)).length>8388608)throw Error('同步文字超過 8 MiB，請先分篇。')
  const {name,headings}=check('template',m.get('template')[0])
  const next={...doc,created:plan.created,title:m.get('title')[0],template:name,templateSections:headings}
  const seen=new Set()
  const mergeRow=(id,existing)=>{
    const value=check(id,m.get(id)[0])
    if(value===null)return null
    const {order,...content}=value
    const row={...(existing||{id,img:'',hits:[]}),...content}
    if(existing&&existing.text!==content.text){
      row.original??=existing.text
      row.hits=[]
    }
    return row
  }
  next.events=[]
  for(const row of doc.events){
    if(!m.has(row.id)){next.events.push(row);continue}
    if(!allowed(row))fail()
    seen.add(row.id)
    const merged=mergeRow(row.id,row)
    if(merged)next.events.push(merged)
  }
  const added=[]
  for(const [id,values] of m){
    if(values.length!==1)fail()
    if(id==='template'||id==='title'||seen.has(id)||values[0]===null)continue
    added.push({row:mergeRow(id,null),order:check(id,values[0]).order})
  }
  added.sort((a,b)=>a.order-b.order)
  for(const {row} of added)next.events.push(row)
  return {doc:next,link:{actor:plan.actor,created:plan.created,book},packet}
}
