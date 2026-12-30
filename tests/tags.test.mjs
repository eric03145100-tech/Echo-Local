import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {tagsOf,fileLabels,fileMatch,eligible,createAdvisor} from '../web/tags.mjs'
const academic=JSON.parse(fs.readFileSync(new URL('../web/academic.json',import.meta.url)))
const rows=Object.entries(academic.details).flatMap(([code,g])=>Object.entries(g.subjects).map(([course,items])=>({field:'m'+code,course,items})))
const advise=createAdvisor(rows)
const doc=(text,title='')=>({title,events:[{kind:'錄音初稿',text}]})
test('Assign only with independent evidence from the local academic vocabulary',()=>{
 const a=advise(doc('我們複習導數、連鎖律、定積分與泰勒級數。'))
 assert.equal(a.course,'微積分');assert.equal(a.field,'m05411');assert.equal(a.auto,true)
 assert.equal(advise(doc('平均數與標準差','統計學')).auto,true)
 assert.equal(advise({events:[{kind:'手記',text:'雜湊表、二元樹、佇列及堆疊'}]}).course,'資料結構')
 assert.equal(advise(doc('','微積分')).auto,false)
 assert.equal(advise(doc('導數與連鎖律')).auto,false)
})
test('Silence, repetitions, untrusted sources and ambiguous contexts never force classification',()=>{
 for(const text of ['','不清楚','同學明天交作業','導數導數導數','微積分微積分微積分','定積分、定積分、定積分','導數、連鎖律、泰勒級數，平均數、標準差、常態分配']){
  assert.ok(!advise(doc(text))?.auto,text)
 }
 for(const extra of [{kind:'AI 草稿'},{asset:true},{speakerAuto:true},{unknown:true}])
  assert.equal(advise({events:[{kind:'錄音初稿',text:'導數 連鎖律 定積分 泰勒級數',...extra}]}),null)
})
test('Respect manual fields, general choices and old backups without tag properties',()=>{
 const old={field:'不分領域',title:'作業',events:[]}
 assert.deepEqual(tagsOf(old.tags),[]);assert.ok(eligible(old));assert.equal(fileLabels(old,{}),'')
 for(const patch of [{course:'專題'},{field:'m05411'},{campus:'某校'},{subjectOrigin:'manual'}])assert.equal(eligible({...old,...patch}),false)
})
test('Normalize and search persistent tags, including exact tag-only queries',()=>{
 const tags=tagsOf(['＃期中考','期中考','Lab  A','LAB A',null,'','x'.repeat(25)])
 assert.deepEqual(tags,['期中考','Lab A'])
 assert.equal(tagsOf(Array.from({length:80},(_,i)=>String(i))).length,20)
 const d={tags,events:[{text:'分組報告'}],course:'心理學'}
 for(const q of ['#期中','＃lab a','考','心理','分組'])assert.ok(fileMatch(d,q,'筆記',{}),q)
 assert.ok(!fileMatch(d,'#分組','筆記',{}))
})
