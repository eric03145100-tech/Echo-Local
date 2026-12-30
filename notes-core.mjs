import {usable,topics} from './lesson.js'
import {extractDeadlines,validDate} from './deadlines.mjs'

const bytes = new TextEncoder()
const clean = x => String(x ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\ufffe\uffff]/g,'')
const line = x => clean(x).replace(/\s+/g,' ').trim()
const two = x => String(x).padStart(2,'0')
export const taipeiDay = ms => Number.isFinite(ms) && Math.abs(ms)<8.64e15-28800000
  ? new Date(ms+28800000).toISOString().slice(0,10) : ''
export function clockLabel(t){
  if(!Number.isFinite(t)||t<0)return '無時間碼'
  return [t/3600,t%3600/60,t%60].map(n=>two(Math.floor(n))).join(':')
}
// Stable non-secret identifier for lines pasted without an Echo event ID.
function lineKey(s){
  let a=2166136261,b=5381
  for(const c of bytes.encode(s)){a=Math.imul(a^c,16777619); b=Math.imul(b,33)^c}
  return (a>>>0).toString(36)+'-'+(b>>>0).toString(36)
}
export function pasted(text){
  const seen=new Map(), out=[]
  for(const raw of text.split(/\r\n?|\n/)){
    let value=raw.trim(), t=null
    const m=value.match(/^(?:\[(\d+(?:\.\d+)?)s\]|\[(?:(\d{1,4}):)?([0-5]?\d):([0-5]\d)\]|(\d{1,3}):([0-5]\d):([0-5]\d)(?=\s))\s*/i)
    if(m){
      t=m[1]!=null?Number(m[1]):Number(m[2]||m[5]||0)*3600+Number(m[3]||m[6])*60+Number(m[4]||m[7])
      value=value.slice(m[0].length).trim()
    }
    if(!value)continue
    const k=lineKey(raw.trim()),n=(seen.get(k)||0)+1
    seen.set(k,n)
    out.push({id:'txt-'+k+'-'+n,kind:'手記',t,text:value})
  }
  return out
}
export function evidence(events){
  const rows=[], used=new Set()
  const ordered=events.filter(e=>e&&typeof e==='object').slice().sort((a,b)=>(a.t??-1)-(b.t??-1))
  ordered.forEach((e,i)=>{
    if(!usable(e))return
    const id=typeof e.id==='string'&&/^[\w-]{1,96}$/.test(e.id)?e.id:'row-'+lineKey(e.text)+'-'+i
    if(used.has(id))throw Error('這份檔案的紀錄編號重複，請先檢查來源。')
    used.add(id)
    const t=Number.isFinite(e.t)&&e.t>=0?e.t:null
    rows.push({id,t,text:clean(e.text).trim(),kind:line(e.kind)||'手記',task:!!e.task,done:!!e.done,star:!!e.star,
      ref:'#'+two(i+1)+' · '+clockLabel(t)})
  })
  return rows.filter(e=>e.text)
}
const stageRules=[
  ['待確認與試做',/待確認|尚未|不確定|暫定|待定|待查|[?？]|試試|試做|再討論/],
  ['技術 Cue 與觸發點',/\b(?:LX|SFX|SQ|Q|cue|GO|DMX)\s*[\d.]*|燈光|追光|燈暗|音效|淡入|淡出|音樂|換景/i],
  ['場次與走位',/第.{1,5}[幕場]|走位|台口|臺口|進場|出場|下場|上場|舞台|舞臺|[左右]側|\b(?:SL|SR|US|DS|blocking)\b/i],
  ['表演調整',/表演|台詞|臺詞|語氣|節奏|停頓|呼吸|動作|情緒|眼神/],
  ['道具與服裝',/道具|服裝|換裝|布景|佈景|鞋子|戲服|道具桌/],
  ['分工與下次排練',/負責|集合|場勘|排練|下次|繳交|交件|準備|記得|截止|待辦|上傳|\bdue\b/i],
  ['其他紀錄',/[\s\S]/]
]
export function groupsFor(rows,mode,custom){
  if(mode==='課堂筆記')return topics(rows)
  if(mode==='劇場排練'){
    const grouped=stageRules.map(([name])=>[name,[]])
    for(const e of rows){
      const priority=/繳交|交件|集合|上傳|截止|報到|\bdue\b/i.test(e.text)||e.task
      const i=stageRules[0][1].test(e.text)?0:priority?5:stageRules.findIndex(([,rx])=>rx.test(e.text))
      grouped[i][1].push(e)
    }
    return grouped.filter(([,a])=>a.length)
  }
  const groups=[...custom,['其他紀錄',rows]]
  const seen=new Set()
  return groups.map(([name,items])=>[name,items.filter(r=>{
    if(seen.has(r.id))return false
    seen.add(r.id);return true
  })]).filter(([,a])=>a.length)
}
export function propose(rows,date){
  const src=new Map(rows.map(e=>[e.id,e])), counts=new Map()
  return extractDeadlines(rows.filter(e=>!e.done),date).map(x=>{
    const n=1+(counts.get(x.sourceId)||0)
    counts.set(x.sourceId,n)
    const id=x.sourceId.startsWith('txt-')?date+'-'+x.sourceId:x.sourceId
    return {...x,key:id+'-'+n,ref:src.get(x.sourceId).ref,t:src.get(x.sourceId).t,title:'',allDay:false,approved:false}
  })
}
export const ready = t=>!!line(t.title)&&validDate(t.date)&&t.date>='1970-01-01'&&t.date<'9999-12-31'&&
  (t.allDay===true?!t.time:/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t.time))
export function selected(tasks){
  const a=tasks.filter(x=>x.approved===true)
  if(a.some(t=>!ready(t)))throw Error('請核對已勾選的作業名稱、日期及時間。')
  return a
}
function wrap(s){
  let out='',size=0
  for(const c of s){
    const n=bytes.encode(c).length
    if(size+n>75){out+='\r\n ';size=1}
    out+=c;size+=n
  }
  return out
}
const stamp=d=>d.toISOString().replace(/[-:]/g,'').split('.')[0]+'Z'
const icalText=s=>line(s).replace(/[\\;,]/g,'\\$&')
export function calendarText(tasks,now=new Date()){
  const a=selected(tasks), keys=new Set(), details=new Set()
  if(!a.length)throw Error('請先逐筆確認期限。')
  const out=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Echo Local//Reviewed Notes 1.0//ZH-TW','CALSCALE:GREGORIAN']
  for(const t of a){
    const sig=JSON.stringify([line(t.title),t.date,t.time])
    if(typeof t.key!=='string'||!/^[\w-]{1,150}$/.test(t.key)||keys.has(t.key)||details.has(sig))throw Error('同一項目重複，請取消一筆或修改名稱。')
    keys.add(t.key);details.add(sig)
    out.push('BEGIN:VEVENT','UID:'+t.key+'@echo-notes.invalid','DTSTAMP:'+stamp(now))
    if(t.allDay===true){
      const next=new Date(Date.parse(t.date+'T00:00:00Z')+86400000).toISOString().slice(0,10)
      out.push('DTSTART;VALUE=DATE:'+t.date.replaceAll('-',''),'DTEND;VALUE=DATE:'+next.replaceAll('-',''))
    }else{
      const start=new Date(t.date+'T'+t.time+':00+08:00')
      out.push('DTSTART:'+stamp(start),'DTEND:'+stamp(new Date(+start+60000)))
    }
    out.push('SUMMARY:截止｜'+icalText(t.title),'DESCRIPTION:'+icalText('Echo '+t.ref+' · '+t.date+' '+(t.time?'台北時間 '+t.time:'全天，未指定時刻')),'TRANSP:TRANSPARENT','END:VEVENT')
  }
  return [...out,'END:VCALENDAR'].map(wrap).join('\r\n')+'\r\n'
}
export const taskText=t=>line(t.title)+'　'+t.date+' '+(t.time?t.time+'（台北）':'（全天）')
export function noteLines({title,date,mode,groups,tasks}){
  const a=selected(tasks),out=[['title',line(title)||mode],['meta',mode+'　／　'+(date||'錄音日期待核')+'　／　台北時間']]
  if(a.length){
    out.push(['h','已核對的截止日'])
    for(const t of a)out.push(['body',taskText(t)+'　'+t.ref])
  }
  for(const [h,items] of groups){
    if(!items.length)continue
    out.push(['h',line(h)])
    for(const e of items)out.push(['body',e.ref+'　'+(e.task?(e.done?'已完成　':'待辦　'):'')+line(e.text)])
  }
  if(out.length===2)throw Error('請先勾選筆記或確認期限。')
  return out
}
export function markdown(lines){
  return lines.map(([k,t])=>({title:'# ',meta:'',h:'## ',body:'- '}[k]+t.replace(/[\\\x60*_{}\[\]<>()#+!|~&$]/g,'\\$&'))).join('\n\n')+'\n'
}
const crlf=s=>clean(s).replace(/\r\n?|\n/g,'\r\n')
const b64=s=>{
  const data=bytes.encode(s);let binary=''
  for(let i=0;i<data.length;i+=4096)binary+=String.fromCharCode(...data.subarray(i,i+4096))
  return btoa(binary)
}
function header(s){
  const chunks=[];let chunk=''
  for(const c of line(s)){
    if(bytes.encode(chunk+c).length>39){chunks.push(chunk);chunk=''}
    chunk+=c
  }
  if(chunk)chunks.push(chunk)
  return chunks.map(t=>'=?UTF-8?B?'+b64(t)+'?=').join('\r\n ')
}
export function eml(subject,body){
  if(!line(subject)||!line(body))throw Error('請補上主旨與內文。')
  return ['X-Unsent: 1','Subject: '+header(subject),'MIME-Version: 1.0','Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64','',...b64(crlf(body)).match(/.{1,76}/g),''].join('\r\n')
}
export function composeURI(subject,body){
  if(!line(subject)||!line(body))return ''
  const u='mailto:?subject='+encodeURIComponent(line(subject))+'&body='+encodeURIComponent(crlf(body))
  return u.length>1800?'':u
}
