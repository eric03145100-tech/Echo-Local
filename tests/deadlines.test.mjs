import test from 'node:test'
import assert from 'node:assert/strict'
import { extractDeadlines, validDate } from '../web/deadlines.mjs'

const parse = (text,date='2026-12-30',task=false) => extractDeadlines([{id:'cue-01',text,task}],date)
const pairs = (...args) => parse(...args).map(({date,time})=>[date,time])
test('calendar validation rejects impossible or imprecise dates',()=>{
  for (const d of ['2026-02-29','2026-04-31','2026-00-01','2027-1-1','junk',null,20261230]) assert.equal(validDate(d),false)
  for (const d of ['2028-02-29','2026-12-30']) assert.equal(validDate(d),true)
})
test('next week starts on Monday, including weekend and New Year',()=>{
  assert.deepEqual(pairs('作業下週四晚上十一點五十九分前繳交'),[['2027-01-07','23:59']])
  assert.deepEqual(pairs('下個星期一交初稿','2027-01-03'),[['2027-01-04','']])
  assert.deepEqual(pairs('這禮拜日交報告'),[['2027-01-03','']])
  assert.deepEqual(pairs('下週四十二點前交作業'),[['','']])
})
test('several tasks in one source keep each original quote and source link',()=>{
  const got = parse('12/31 23:59交心得，1/2 18:00交模型；明天交劇本。')
  assert.deepEqual(got.map(x=>x.quote),['12/31 23:59交心得','1/2 18:00交模型','明天交劇本'])
  assert.deepEqual(got.map(x=>x.date),['2026-12-31','2027-01-02','2026-12-31'])
  assert.ok(got.every(x=>x.sourceId==='cue-01'))
  assert.match(got[1].reason,/隔年/)
  assert.match(got[2].reason,/全天/)
  assert.equal(got[2].time,'')
})
test('Chinese dates accept spacing, full-width characters and clock forms',()=>{
  assert.deepEqual(pairs('2027 年 1 月 8 日（五）下午五點半截止'),[['2027-01-08','17:30']])
  assert.deepEqual(pairs('二〇二七年一月七日（星期四）請上傳'),[['2027-01-07','']])
  assert.deepEqual(pairs('作業明晚八點交。作業後天 ００：００ 交'),[['2026-12-31','20:00'],['2027-01-01','00:00']])
  assert.deepEqual(pairs('明天下午兩點交作業。明天中午十二點交報告'),[['2026-12-31','14:00'],['2026-12-31','12:00']])
})
test('English and bilingual deadlines',()=>{
  assert.deepEqual(pairs('Lighting report due tomorrow at 8 pm'),[['2026-12-31','20:00']])
  assert.deepEqual(pairs('心得 due 2027-01-09 11:59 PM'),[['2027-01-09','23:59']])
  assert.deepEqual(pairs('Scene notes deadline 2027/01/09 12:05 AM'),[['2027-01-09','00:05']])
  assert.deepEqual(pairs('due 01/02'),[['','']])
})
test('rehearsal times and editorial notes are not delivery deadlines',()=>{
  for (const t of ['最晚明天 16:00 集合','下週五彩排，請在劇場報到','明天排練 17:00','明天走位','Rehearsal canceled due to rain']) assert.deepEqual(parse(t,undefined,true),[])
  assert.deepEqual(parse('作業的評分方式。作業設計的理論。'),[])
  assert.deepEqual(pairs('明天 15:00 集合，心得 1/5 繳交'),[['2027-01-05','']])
  assert.deepEqual(pairs('明天交排練紀錄，後天 17:30 彩排'),[['2026-12-31','']])
})
test('do not infer bare weekdays, unanchored dates or impossible months',()=>{
  for (const s of ['週四截止','下次上課繳交','2/30 交作業','2027-02-29 交劇本','2027/01/08（週一）截止','明天或後天繳交','下週四截止？','今晚截止']) assert.deepEqual(pairs(s),[['','']],s)
  for (const s of ['明天繳交','12/31 繳交']) assert.deepEqual(pairs(s,''),[['','']])
  assert.deepEqual(pairs('2027-01-05 繳交',''),[['2027-01-05','']])
})
test('unresolved or invalid clock times stay blank for manual review',()=>{
  for (const t of ['25:00','24:00','23:62','下午17:00','8點','午夜','晚上十二點','8:00 到 10:00','9:00 PST','8:3','19:00:45','下午三點一刻']) assert.deepEqual(pairs('作業明天'+t+'交'),[['','']],t)
})
test('negation and revised dates cannot produce an old confirmed date',()=>{
  for (const t of ['作業明天不用交了','不是明天交作業，改到下週五','作業明天交。更正，後天才截止。','原定 1/2 提交，延至 1/4','Assignment not due tomorrow']) {
    const list=parse(t)
    assert.ok(list.length)
    assert.ok(list.every(x=>!x.date && !x.time && x.reason))
  }
})
test('English calendar month names and ordinal suffixes',()=>{
  assert.deepEqual(pairs('Assignment due January 7th, 2027 at 11:59 pm'),[['2027-01-07','23:59']])
  assert.deepEqual(pairs('Submit the lighting plot by Jan 8 at 19:00'),[['2027-01-08','19:00']])
  assert.deepEqual(pairs('Assignment due February 30, 2027'),[['','']])
})
test('long punctuation-heavy source remains one piece of evidence',()=>{
  const quote='課堂摘要，'.repeat(3000)+'下週四前交作業'
  const [item]=parse(quote)
  assert.equal(item.quote,quote)
  assert.equal(item.date,'2027-01-07')
})
test('theatre deliverables and colloquial minutes without 分',()=>{
  assert.deepEqual(pairs('下週四晚上十一點五十九以前要交燈圖'),[['2027-01-07','23:59']])
  assert.deepEqual(pairs('明天交走位表。下週五繳交排練紀錄'),[['2026-12-31',''],['2027-01-08','']])
  assert.deepEqual(pairs('明天 14:00 集合，下午五點交走位表'),[['','']])
})
