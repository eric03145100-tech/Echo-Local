import test from 'node:test'
import assert from 'node:assert/strict'
import {
  taipeiDay, clockLabel, pasted, evidence, groupsFor, propose, ready, selected,
  calendarText, taskText, noteLines, markdown, eml, composeURI
} from '../web/notes-core.mjs'

const base = '2026-12-30'
const now = new Date('2026-12-30T16:00:02Z')
const task = (changes = {}) => ({
  approved:true, allDay:false, key:'evt-01-1', title:'燈光報告',
  date:'2027-01-01', time:'00:05', ref:'#01 · 00:03:40',
  quote:'私人原句不應隨行事曆匯出', ...changes
})
const unfold = text => text.replace(/\r\n /g,'')

test('Taipei recording day rolls over at 16:00 UTC regardless of system timezone',()=>{
  assert.equal(taipeiDay(Date.parse('2026-12-31T15:59:59.999Z')),'2026-12-31')
  assert.equal(taipeiDay(Date.parse('2026-12-31T16:00:00Z')),'2027-01-01')
  for (const value of [null,undefined,NaN,Infinity,'2026-12-30']) assert.equal(taipeiDay(value),'')
  assert.equal(clockLabel(90061.8),'25:01:01')
  assert.equal(clockLabel(null),'無時間碼')
})

test('iOS seconds, bracketed timestamps and plain text keep evidence identities',()=>{
  const src = '[72s] 第一場\r\n[12:34] 走位\n[1:20:03] Cue\r01:20:04 台詞\n無時間\n無時間\n[12s]  '
  const rows = pasted(src)
  assert.deepEqual(rows.map(r=>r.t),[72,754,4803,4804,null,null])
  assert.deepEqual(rows.map(r=>r.text),['第一場','走位','Cue','台詞','無時間','無時間'])
  assert.equal(new Set(rows.map(r=>r.id)).size,rows.length)
  assert.deepEqual(pasted('新增一筆\n'+src).slice(1),rows)
})

test('exclude unverified sources and keep original timeline indices after filtering',()=>{
  const reject = [{unknown:true},{ocr:'OCR 待核'},{speakerAuto:true},
    ...['AI 草稿','授權配圖','未讀取','復原提示','教材定位','說話者分段'].map(kind=>({kind}))]
  const rows = evidence([
    {id:'b',kind:'手記',text:'  走位\u0000更正  ',t:9},
    ...reject.map((x,i)=>({id:'x'+i,text:'明天交報告',t:2,...x})),
    {id:'a',kind:'錄音初稿',text:'開場',t:0}, null
  ])
  assert.deepEqual(rows.map(x=>[x.id,x.ref,x.text]),[['a','#01 · 00:00:00','開場'],['b','#11 · 00:00:09','走位更正']])
  assert.deepEqual(propose(rows,base),[])
  assert.throws(()=>evidence([rows[0],rows[0]]),/重複/)
})

test('classroom categories retain task priority and original records',()=>{
  const rows = evidence(pasted('概念與定義\n例如側光\n問題待查？\n定義作業'))
  rows[3].task=true
  const groups = new Map(groupsFor(rows,'課堂筆記'))
  for (const [i,name] of ['概念與定義','舉例與應用','問題與待查','作業與評量'].entries())
    assert.deepEqual(groups.get(name),[rows[i]])
})

test('tentative stage cues stay separate from confirmed instructions, without duplicates',()=>{
  const rows=evidence(pasted('LX 12 燈暗，待確認\n第二場走位時 LX 13 GO\n第一幕從 SR 上場\n停頓後說臺詞\n道具桌\n下次排練集合\n頁碼'))
  const groups=groupsFor(rows,'劇場排練')
  assert.deepEqual(groups.map(([k])=>k),['待確認與試做','技術 Cue 與觸發點','場次與走位','表演調整','道具與服裝','分工與下次排練','其他紀錄'])
  assert.deepEqual(groups.flatMap(([,a])=>a),rows)
  assert.deepEqual(groupsFor(rows,'自訂',[['自選',[rows[1]]],['重覆',[rows[1]]]]),
                   [['自選',[rows[1]]],['其他紀錄',rows.filter((_,i)=>i!==1)]])
})

test('scan beyond 20 rows, exclude completed tasks, reset approvals and keep stable keys',()=>{
  const rows=evidence(pasted('明天交報告\n'.repeat(21)+'[72s] 12/31 23:59交心得，1/2 18:00交模型'))
  rows[0].done=true
  const found=propose(rows,base)
  assert.equal(found.length,22)
  assert.equal(new Set(found.map(t=>t.key)).size,22)
  assert.ok(found.every(t=>t.approved===false&&t.title===''))
  assert.equal(found.at(-1).ref,'#22 · 00:01:12')
  assert.equal(found.at(-1).date,'2027-01-02')
  found[0].approved=true
  const again=propose(rows,base)
  assert.equal(again[0].approved,false)
  assert.deepEqual(again.map(t=>t.key),found.map(t=>t.key))
  assert.notEqual(propose(rows,'2026-12-31')[0].key,found[0].key)
})

test('explicit approval, title, valid date and either a valid time or all-day are required',()=>{
  for(const changes of [{title:'  '},{date:'2027-02-29'},{time:'24:00'},{time:''},{allDay:true}]){
    assert.equal(ready(task(changes)),false)
    assert.throws(()=>selected([task(changes)]),/核對/)
  }
  assert.deepEqual(selected([task({approved:'true'}),task({approved:false,date:''})]),[])
  assert.throws(()=>calendarText([task({approved:false})],now),/確認/)
  assert.equal(ready(task({time:'',allDay:true})),true)
})

test('ICS uses UTC for one-minute Taipei deadlines, exclusive calendar dates for all-day',()=>{
  const one=task(), two=task({key:'evt-02',date:'2028-02-29',time:'',allDay:true})
  const text=unfold(calendarText([one,two,task({approved:false})],now))
  assert.equal((text.match(/BEGIN:VEVENT/g)||[]).length,2)
  assert.match(text,/DTSTAMP:20261230T160002Z\r\nDTSTART:20261231T160500Z\r\nDTEND:20261231T160600Z/)
  assert.match(text,/DTSTART;VALUE=DATE:20280229\r\nDTEND;VALUE=DATE:20280301/)
  assert.ok(text.includes('UID:evt-01-1@echo-notes.invalid'))
  assert.ok(text.includes(one.ref))
  assert.ok(!text.includes(one.quote))
  assert.doesNotMatch(text,/ATTENDEE|ORGANIZER|VALARM|METHOD:/)
  assert.ok(text.endsWith('END:VCALENDAR\r\n'))
})

test('UTF-8 folding does not cut multibyte characters or permit extra ICS properties',()=>{
  const title='舞臺🎭'.repeat(30)+',;\\\r\nATTENDEE:someone'
  const raw=calendarText([task({title})],now)
  assert.ok(raw.includes('\r\n '))
  for(const s of raw.split('\r\n'))assert.ok(Buffer.byteLength(s)<=75)
  assert.doesNotMatch(raw,/(?<!\r)\n|\r(?!\n)|\r\nATTENDEE:/)
  assert.ok(unfold(raw).includes('SUMMARY:截止｜'+'舞臺🎭'.repeat(30)+'\\,\\;\\\\ ATTENDEE:someone'))
})

test('block duplicate UID or same normalized title and moment, allow different homework',()=>{
  const t=task()
  assert.throws(()=>calendarText([task({key:undefined})],now))
  assert.throws(()=>calendarText([task({key:null})],now))
  for(const other of [{title:'另一份'},{key:'id-2',title:' 燈光報告  '},{key:'id\r\nOTHER:bad'}])
    assert.throws(()=>calendarText([t,task(other)],now))
  assert.doesNotThrow(()=>calendarText([t,task({key:'id-2',title:'心得'})],now))
})

test('Word/Markdown outline includes only selected notes and explicitly approved due dates',()=>{
  const rows=evidence(pasted('[92s] <img> [link](url)\n[102s] 私下討論'))
  rows[0].task=true
  const doc={title:'排練筆記',mode:'劇場排練',date:base,groups:[['走位',[rows[0]]]],
    tasks:[task(),task({title:'舊版時間',approved:false})]}
  const lines=noteLines(doc),md=markdown(lines)
  assert.ok(lines.some(([,text])=>text.includes(taskText(task()))))
  assert.match(md,/^# 排練筆記\n/)
  assert.ok(md.includes('00:01:32　待辦　\\<img\\> \\[link\\]\\(url\\)'))
  assert.doesNotMatch(md,/私下討論|舊版時間|私人原句/)
  assert.throws(()=>noteLines({...doc,groups:[],tasks:[]}),/勾選/)
})

test('unsent draft encodes long subject and body safely, leaves recipients unset',()=>{
  const subject='燈光🎭'.repeat(16)+'\r\nBcc: not-a-header', body='第一行\r第二行\n第三行\r\n'+'測試'.repeat(100)
  const raw=eml(subject,body)
  const [headers,encoded]=raw.split('\r\n\r\n')
  assert.match(headers,/^X-Unsent: 1\r\nSubject: /)
  assert.doesNotMatch(headers,/^(To|Cc|Bcc|From):/im)
  const words=[...headers.matchAll(/=\?UTF-8\?B\?([^?]+)\?=/g)]
  assert.ok(words.length>1&&words.every(([word])=>word.length<=75))
  assert.equal(words.map(([,s])=>Buffer.from(s,'base64').toString()).join(''),subject.replace('\r\n',' '))
  assert.ok(encoded.split('\r\n').every(x=>x.length<=76))
  assert.equal(Buffer.from(encoded,'base64').toString(),body.replace(/\r\n?|\n/g,'\r\n'))
  assert.throws(()=>eml(' ','內容'))
})

test('mailto sets only subject and body, refuses empty or too-long content',()=>{
  const url=new URL(composeURI('回覆 &cc=x\nBcc: y','第一行\n第二行 &to=z'))
  assert.equal(url.protocol,'mailto:')
  assert.equal(url.pathname,'')
  assert.deepEqual([...url.searchParams],[['subject','回覆 &cc=x Bcc: y'],['body','第一行\r\n第二行 &to=z']])
  assert.equal(composeURI('記錄','作業'.repeat(150)),'')
  assert.equal(composeURI('請確認',''),'')
})

test('technical department names do not override assembly calls and deliverables',()=>{
  const rows=evidence(pasted('燈光組明天 18:00 前繳交燈圖。\n明天下午三點集合，從進場開始排練。\n明天集合？時間待確認。'))
  const groups=new Map(groupsFor(rows,'劇場排練'))
  assert.deepEqual(groups.get('分工與下次排練'),rows.slice(0,2))
  assert.deepEqual(groups.get('待確認與試做'),[rows[2]])
  assert.equal(propose(rows,'2026-12-30').length,1)
})
