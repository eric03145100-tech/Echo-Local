import {test} from 'node:test'
import assert from 'node:assert/strict'
import {
  emptyBook,validateBook,versions,versionMap,
  mergeBooks as merge,writeMany,writeValue as write
} from '../web/sync-register.mjs'

const [doc,A,B,C,D,line1,line2] = [...'dabc012'].map(c=>c.repeat(8)+'-1234-4abb-81ab-'+c.repeat(12))
const blank = emptyBook(doc)
const seed = write(blank,'title','開場',A)
const edit = write(seed,'title','第二幕',B)
const removed = write(seed,'title',null,A)
const third = write(seed,'title','尾聲',C)
const copy = obj=>JSON.parse(JSON.stringify(obj))

test('independent additions and concurrent writes stay visible in any import order',()=>{
  const x = writeMany(blank,[{id:line1,value:'LX 5'},{id:'title',value:'排練稿'}],A)
  const y = writeMany(blank,[{id:line2,value:'SFX 7'},{id:'title',value:'技排稿'}],B)
  const z = merge(x,y)
  assert.deepEqual(z,merge(y,x))
  assert.deepEqual(versions(z,'title'),['排練稿','技排稿'])
  assert.deepEqual(versions(z,line1),['LX 5'])
  assert.deepEqual(versions(z,line2),['SFX 7'])
  assert.deepEqual(versions(z,'template'),[])
  assert.deepEqual(versionMap(z),new Map([[line1,['LX 5']],[line2,['SFX 7']],['title',['排練稿','技排稿']]]))
})
test('a delete is a version, not an absent item, and old files cannot resurrect values',()=>{
  const byOther = write(seed,'title',null,C)
  assert.deepEqual(versions(merge(byOther,seed),'title'),[null])
  assert.deepEqual(merge(removed,seed),removed)
  const conflict = merge(edit,removed)
  assert.deepEqual(versions(conflict,'title'),[null,'第二幕'])
  for (const value of [null,'第二幕','修改後','']) {
    const selected = write(conflict,'title',value,C)
    assert.deepEqual(versions(selected,'title'),[value])
    for (const old of [seed,edit,removed,conflict]) assert.deepEqual(merge(old,selected),selected)
  }
})
test('same content is displayed once while preserving each causal branch',()=>{
  const identical = write(seed,'title','第二幕',C)
  const pair = merge(edit,identical)
  assert.deepEqual(versions(pair,'title'),['第二幕'])
  const correction = write(edit,'title','第二幕第二場',B)
  assert.deepEqual(versions(merge(pair,correction),'title'),['第二幕第二場','第二幕'])
  const chosen = write(pair,'title','第二幕第二場',D)
  assert.deepEqual(merge(chosen,pair),chosen)
  assert.deepEqual(versions(merge(removed,write(seed,'title',null,C)),'title'),[null])
})
test('concurrent offline changes after a partial merge preserve the unseen branch',()=>{
  const choice = write(merge(removed,edit),'title','第二稿',B)
  assert.deepEqual(versions(merge(choice,third),'title'),['第二稿','尾聲'])
  const full = write(merge(choice,third),'title','定稿',A)
  assert.deepEqual(merge(full,merge(removed,merge(edit,third))),full)
})
test('join is commutative, associative, idempotent on independent replica histories',()=>{
  const x = write(merge(edit,removed),'title','合併稿',A)
  const y = write(merge(removed,third),'title','備用稿',C)
  const z = writeMany(edit,[{id:'template',value:'theatre'},{id:line1,value:'新的紀錄'}],B)
  const states = [blank,seed,edit,removed,third,x,y,z,merge(x,y)]
  for (const a of states) {
    assert.deepEqual(merge(a,a),a)
    for (const b of states) {
      assert.deepEqual(merge(a,b),merge(b,a))
      for (const c of states) assert.deepEqual(merge(a,merge(b,c)),merge(merge(a,b),c))
    }
  }
})
test('equal actor/counter with differing live values and mismatched documents are rejected',()=>{
  for (const value of [null,'分叉']) {
    const wrong = write(seed,'title',value,B)
    assert.throws(()=>merge(edit,wrong),/不同內容/)
    assert.throws(()=>merge(wrong,edit),/不同內容/)
  }
  assert.throws(()=>merge(seed,emptyBook(D)),/不同文件/)
})
test('batched edits are atomic, canonical and independent of input mutation',()=>{
  const before = copy(seed)
  const batch = [{id:line2,value:null},{id:'template',value:'課堂'},{id:line1,value:'示例'}]
  const book = writeMany(seed,batch,A)
  assert.deepEqual(book,writeMany(seed,batch.slice().reverse(),A))
  assert.deepEqual(book,batch.reduce((b,c)=>write(b,c.id,c.value,A),seed))
  assert.deepEqual(book,validateBook(copy(book)))
  assert.throws(()=>writeMany(seed,[batch[0],batch[0]],B))
  assert.throws(()=>writeMany(seed,[batch[0],{id:'title',value:false}],B))
  const result = merge(book,seed)
  result.items.find(i=>i.id==='title').clock[0].value='bad'
  assert.deepEqual(versions(book,'title'),['開場'])
  assert.deepEqual(seed,before)
})
test('rejects malformed IDs, values, unknown formats and invalid clocks',()=>{
  for (const id of ['__proto__','prototype','constructor','TITLE',A.toUpperCase(),null,4,'',A+'\n']) {
    assert.throws(()=>emptyBook(id))
    assert.throws(()=>write(seed,id,'x',C))
    assert.throws(()=>write(seed,'template','x',id))
    assert.throws(()=>versions(seed,id))
  }
  assert.equal(versions(write(seed,line1,'x'.repeat(150000),A),line1)[0].length,150000)
  for (const bad of ['x'.repeat(150001),undefined,0,true,{},[]]) assert.throws(()=>write(seed,'title',bad,A))
  for (const counter of [-1,0,NaN,Infinity,'1',1.5,Number.MAX_SAFE_INTEGER+1]) {
    const b=copy(seed)
    b.items[0].clock[0].counter=counter
    assert.throws(()=>validateBook(b))
  }
  const max=copy(seed)
  max.items[0].clock[0].counter=Number.MAX_SAFE_INTEGER
  assert.throws(()=>write(max,'title',null,A))
  for (const bad of [null,[],{}, {...seed,format:'1'}, {...seed,format:2},
    {...seed,items:seed.items.concat(seed.items)}, {...seed,items:new Array(3)},
    {...seed,items:[{id:'title',clock:[]}]},
    {...seed,items:[{id:'title',clock:[{actor:A,counter:1}]}]},
    {...seed,items:[{id:'template',clock:[{actor:A,counter:1,value:'x'},{actor:A,counter:2,value:'y'}]}]}
  ]) assert.throws(()=>validateBook(bad))
})
test('never uses inherited keys, dynamic getters, or non-data fields from a supplied book',()=>{
  let called=false
  const getter=copy(seed)
  Object.defineProperty(getter.items[0].clock[0],'value',{enumerable:true,get(){called=true;return 'x'}})
  const polluted=copy(seed)
  polluted.items[0].clock[0]=Object.create({actor:A,counter:1,value:'hidden'})
  const extra=copy(seed)
  extra.items[0].clock[0].constructor='x'
  const symbol=copy(seed)
  symbol.items[Symbol.iterator]=()=>{called=true;return [][Symbol.iterator]()}
  const injected=JSON.parse(JSON.stringify(seed).replace('{"format"','{"__proto__":{},"format"'))
  for (const bad of [getter,polluted,extra,symbol,injected,Object.create(seed)]) {
    assert.throws(()=>validateBook(bad))
    assert.throws(()=>merge(seed,bad))
  }
  assert.equal(called,false)
})
