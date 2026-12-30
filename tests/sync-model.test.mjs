import test from 'node:test'
import assert from 'node:assert/strict'
import {planSync,completeSync} from '../web/sync-model.mjs'

const uuid = () => crypto.randomUUID()
const recorded = Date.parse('2026-12-30T02:00:00Z')
const blank = () => ({id:uuid(),title:'',created:recorded+86400000,template:'大學講義',events:[],parts:0})
const note = (text,t=15) => ({id:uuid(),kind:'手記',text,t})
const lesson = () => ({...blank(),title:'燈光技術',created:recorded,events:[note('LX 1 預備'),note('幕落 GO',40)]})
const wire = data => JSON.parse(JSON.stringify(data))
function apply(doc,link=null,packet=null) {
  const plan = planSync(doc,link&&wire(link),packet&&wire(packet))
  assert.deepEqual(plan.conflicts,[])
  const result = completeSync(doc,plan)
  assert.ok(result.doc && result.packet && result.link)
  return result
}
function devices() {
  const phone = apply(lesson())
  const tablet = apply(blank(),null,phone.packet)
  return {phone,tablet}
}
function rows(doc) {
  return doc.events.map(({id,kind,text,t})=>({id,kind,text,t})).sort((a,b)=>a.id.localeCompare(b.id))
}
function choice(plan,id,match) {
  const field=plan.conflicts.find(x=>x.id===id)
  assert.ok(field,'missing conflict for '+id)
  const selected=field.values.find(x=>match===null ? x===null : x?.includes(match))
  assert.notEqual(selected,undefined)
  return [id,selected]
}
test('join an empty device, keep the recording date and repeat the same packet without duplicates',()=>{
  const {phone,tablet} = devices()
  assert.equal(tablet.doc.title,phone.doc.title)
  assert.equal(tablet.doc.created,recorded)
  assert.equal(tablet.doc.template,phone.doc.template)
  assert.deepEqual(rows(tablet.doc),rows(phone.doc))
  let current=tablet
  for(let n=0;n<4;n++) current=apply(current.doc,current.link,phone.packet)
  assert.deepEqual(rows(current.doc),rows(phone.doc))
  assert.equal(current.doc.events.length,2)
  const roundTrip=apply(phone.doc,phone.link,current.packet)
  assert.deepEqual(rows(roundTrip.doc),rows(phone.doc))
})
test('two devices edit separate notes and add independent rows before reconnecting',()=>{
  const {phone,tablet} = devices()
  const [a,b]=phone.doc.events.map(e=>e.id)
  phone.doc.events.find(e=>e.id===a).text='LX 1 改為 LX 4'
  tablet.doc.events.find(e=>e.id===b).text='黑場後 GO'
  phone.doc.title='技排筆記'
  tablet.doc.template='排練筆記'
  const l=note('舞台左側集合',90),r=note('道具放回桌上',91)
  phone.doc.events.push(l)
  tablet.doc.events.push(r)
  const left=apply(phone.doc,phone.link)
  const right=apply(tablet.doc,tablet.link)
  const x=apply(left.doc,left.link,right.packet)
  const y=apply(right.doc,right.link,left.packet)
  assert.deepEqual(rows(x.doc),rows(y.doc))
  assert.equal(x.doc.title,'技排筆記')
  assert.equal(y.doc.title,'技排筆記')
  assert.equal(x.doc.template,'排練筆記')
  assert.equal(y.doc.template,'排練筆記')
  assert.deepEqual(new Map(x.doc.events.map(e=>[e.id,e.text])),new Map([[a,'LX 1 改為 LX 4'],[b,'黑場後 GO'],[l.id,l.text],[r.id,r.text]]))
  assert.equal(x.doc.events.length,4)
})
test('a local unexported edit survives an incoming update of a different row',()=>{
  const {phone,tablet} = devices()
  const a=phone.doc.events[0].id
  phone.doc.events[0].text='Cue 已核對'
  tablet.doc.events.find(e=>e.id!==a).text='明天交燈圖'
  const send=apply(phone.doc,phone.link)
  const both=apply(tablet.doc,tablet.link,send.packet)
  assert.deepEqual(new Set(both.doc.events.map(e=>e.text)),new Set(['Cue 已核對','明天交燈圖']))
  assert.deepEqual(rows(apply(send.doc,send.link,both.packet).doc),rows(both.doc))
})
test('deletion propagates both ways and importing a stale file does not resurrect the row',()=>{
  const {phone,tablet} = devices()
  const old=wire(phone.packet)
  const id=tablet.doc.events[0].id
  tablet.doc.events=tablet.doc.events.filter(e=>e.id!==id)
  const removed=apply(tablet.doc,tablet.link)
  const merged=apply(phone.doc,phone.link,removed.packet)
  const stale=apply(merged.doc,merged.link,old)
  assert.equal(stale.doc.events.length,1)
  assert.ok(stale.doc.events.every(e=>e.id!==id))
  assert.deepEqual(rows(apply(removed.doc,removed.link,stale.packet).doc),rows(stale.doc))
})
test('require explicit resolution of every divergent note and title, then converge on both replicas',()=>{
  const {phone,tablet} = devices()
  const id=phone.doc.events[0].id
  phone.doc.title='第一天'
  tablet.doc.title='第二天'
  phone.doc.events[0].text='LX 8'
  tablet.doc.events.find(e=>e.id===id).text='LX 9'
  const left=apply(phone.doc,phone.link)
  const right=apply(tablet.doc,tablet.link)
  const before=wire(left.doc)
  const plan=planSync(left.doc,wire(left.link),wire(right.packet))
  assert.deepEqual(new Set(plan.conflicts.map(c=>c.id)),new Set(['title',id]))
  const title=choice(plan,'title','第二天'), row=choice(plan,id,'LX 8')
  assert.throws(()=>completeSync(left.doc,plan))
  assert.throws(()=>completeSync(left.doc,plan,new Map([title])))
  assert.throws(()=>completeSync(left.doc,plan,new Map([title,[id,'unlisted version']])))
  assert.deepEqual(wire(left.doc),before)
  const resolved=completeSync(left.doc,plan,new Map([row,title]))
  assert.equal(resolved.doc.title,'第二天')
  assert.equal(resolved.doc.events.find(e=>e.id===id).text,'LX 8')
  const received=apply(right.doc,right.link,resolved.packet)
  assert.equal(received.doc.title,resolved.doc.title)
  assert.deepEqual(rows(received.doc),rows(resolved.doc))
  for (const packet of [right.packet,left.packet,phone.packet]) {
    const repeat=apply(received.doc,received.link,packet)
    assert.deepEqual(rows(repeat.doc),rows(resolved.doc))
    assert.equal(repeat.doc.title,'第二天')
  }
})
test('concurrent edit and deletion offer a tombstone alongside the edited text',()=>{
  for (const preferred of [null,'新版本']) {
    const {phone,tablet}=devices()
    const id=phone.doc.events[0].id
    phone.doc.events.shift()
    tablet.doc.events.find(e=>e.id===id).text='新版本'
    const gone=apply(phone.doc,phone.link)
    const changed=apply(tablet.doc,tablet.link)
    const plan=planSync(changed.doc,changed.link,gone.packet)
    assert.equal(plan.conflicts.length,1)
    assert.equal(plan.conflicts[0].id,id)
    assert.equal(plan.conflicts[0].values.length,2)
    assert.ok(plan.conflicts[0].values.includes(null))
    assert.throws(()=>completeSync(changed.doc,plan))
    const done=completeSync(changed.doc,plan,new Map([choice(plan,id,preferred)]))
    const returned=apply(gone.doc,gone.link,done.packet)
    const replay=apply(returned.doc,returned.link,changed.packet)
    for(const state of [done,returned,replay]) {
      const found=state.doc.events.find(e=>e.id===id)
      if(preferred===null) assert.equal(found,undefined)
      else assert.equal(found?.text,preferred)
    }
  }
})
test('independent edits to identical content need no conflict dialog',()=>{
  const {phone,tablet}=devices()
  phone.doc.events[0].text='同一個修訂'
  tablet.doc.events.find(e=>e.id===phone.doc.events[0].id).text='同一個修訂'
  const left=apply(phone.doc,phone.link), right=apply(tablet.doc,tablet.link)
  const joined=apply(left.doc,left.link,right.packet)
  assert.equal(joined.doc.events.filter(e=>e.text==='同一個修訂').length,1)
})
test('matching titles never authorize importing another lesson or taking over a nonempty document',()=>{
  const {phone,tablet}=devices()
  const other=apply(lesson())
  assert.throws(()=>planSync(phone.doc,phone.link,other.packet))
  assert.throws(()=>planSync(tablet.doc,tablet.link,other.packet))
  for (const doc of [{...blank(),title:phone.doc.title},{...blank(),events:[note('本機資料')]},{...blank(),parts:2},{...blank(),draft:'尚未送出'}]) {
    const before=wire(doc)
    assert.throws(()=>planSync(doc,null,phone.packet))
    assert.deepEqual(wire(doc),before)
  }
})
test('packet contains approved note fields only, not private draft, attachments, credentials, audio or speech metadata',()=>{
  const doc=lesson()
  Object.assign(doc,{
    draft:'PRIVATE_NOTE_DRAFT',password:'PRIVATE_SECRET',apiKey:'PRIVATE_KEY',token:'PRIVATE_TOKEN',
    credentials:{pass:'PRIVATE_WEBDAV'},names:{1:'PRIVATE_SPEAKER'},voiceprints:['PRIVATE_PRINT'],
    audio:'PRIVATE_RECORDING',attachments:['PRIVATE_ATTACHMENT'],emailDraft:'PRIVATE_MAIL',
    model:'PRIVATE_MODEL',approvals:['PRIVATE_APPROVAL'],custom:'PRIVATE_TERMS',folder:'PRIVATE_FOLDER'
  })
  Object.assign(doc.events[0],{audio:'PRIVATE_CLIP',
    label:'PRIVATE_LABEL',who:'PRIVATE_WHO',password:'PRIVATE_PASS',raw:'PRIVATE_RAW',
    extra:{secret:'PRIVATE_OTHER'},embedding:['PRIVATE_VECTOR']})
  doc.events.push({...note('PRIVATE_CAPTION'),img:'data:image/png;base64,PRIVATE_IMAGE'},
    {...note('PRIVATE_OCR'),ocr:true},{...note('PRIVATE_ASSET'),asset:'PRIVATE_ASSET_ID'},
    {...note('PRIVATE_UNKNOWN'),unknown:true},{...note('PRIVATE_GENERATION'),kind:'AI 草稿'},{...note('PRIVATE_PICTURE'),kind:'授權配圖',img:'PRIVATE_MEDIA'})
  const sent=apply(doc)
  assert.doesNotMatch(JSON.stringify(sent.packet),/PRIVATE_/)
  assert.match(JSON.stringify(sent.packet),/LX 1 預備/)
  const received=apply(blank(),null,sent.packet)
  assert.doesNotMatch(JSON.stringify(received.doc),/PRIVATE_/)
  assert.equal(received.doc.events.length,2)
  received.doc.events.find(e=>e.id===doc.events[0].id).text='LX 6 已核對'
  const resent=apply(received.doc,received.link)
  const returned=apply(sent.doc,sent.link,resent.packet)
  assert.doesNotMatch(JSON.stringify(returned.packet),/PRIVATE_/)
  assert.equal(returned.doc.draft,'PRIVATE_NOTE_DRAFT')
  assert.equal(returned.doc.events.find(e=>e.id===doc.events[0].id)?.text,'LX 6 已核對')
  assert.ok(returned.doc.events.some(e=>e.text==='PRIVATE_GENERATION'))
})
test('stale previews and malformed incoming fields fail without changing local content',()=>{
  const doc={...lesson(),rev:uuid()}
  const plan=planSync(doc)
  assert.throws(()=>completeSync({...doc,rev:uuid()},plan))
  assert.throws(()=>completeSync({...doc,id:uuid()},plan))
  const state=completeSync(doc,plan)
  const before=wire(state.doc)
  const original=state.packet
  for(const mutate of [
    p=>{p.created++},
    p=>{p.password='PRIVATE_PASS'},
    p=>{p.book.items=p.book.items.filter(e=>e.id!=='template')},
    p=>{p.book.items.find(e=>e.id==='title').clock[0].value=null},
    p=>{p.book.items.find(e=>e.id==='template').clock[0].value='{"name":"bad","headings":null}'},
    p=>{const dot=p.book.items.find(e=>e.id===doc.events[0].id).clock[0]
        dot.value=JSON.stringify({...JSON.parse(dot.value),img:'PRIVATE_IMAGE'})}
  ]) {
    const payload=wire(original)
    mutate(payload)
    assert.throws(()=>planSync(state.doc,state.link,payload))
    assert.deepEqual(wire(state.doc),before)
  }
  assert.throws(()=>planSync({...state.doc,events:[...state.doc.events,state.doc.events[0]]},state.link))
})
test('custom template shares only its name and sections, task flags and subtitle timing survive the round trip',()=>{
  const doc=lesson()
  doc.template='自訂 · 走位記錄'
  doc.templateSections=['場次','動作','待辦']
  doc.prompt='PRIVATE_TEMPLATE_PROMPT'
  Object.assign(doc.events[0],{kind:'逐字稿',subtitle:true,end:28,star:true})
  Object.assign(doc.events[1],{kind:'待辦',task:true,done:true})
  const left=apply(doc)
  assert.doesNotMatch(JSON.stringify(left.packet),/PRIVATE_TEMPLATE_PROMPT/)
  const {doc:remote}=apply(blank(),null,left.packet)
  assert.equal(remote.template,doc.template)
  assert.deepEqual(remote.templateSections,doc.templateSections)
  const sub=remote.events.find(x=>x.id===doc.events[0].id)
  assert.deepEqual([sub.kind,sub.t,sub.end,sub.star,sub.subtitle],['逐字稿',15,28,true,true])
  const task=remote.events.find(x=>x.id===doc.events[1].id)
  assert.deepEqual([task.kind,task.task,task.done],['待辦',true,true])
})
