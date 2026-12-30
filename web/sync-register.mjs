// A dotted version vector per field. The counter for an actor covers all its
// earlier edits to that field. A live dot owns "value" (null means deletion).
// Dots whose values were replaced still carry a counter to reject stale copies.
// Independently writable replicas MUST use distinct actor IDs.
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const owns = (obj,key) => Object.prototype.hasOwnProperty.call(obj,key)
const live = dot => owns(dot,'value')
const by = key => (a,b) => a[key] < b[key] ? -1 : a[key] > b[key] ? 1 : 0
const byActor = by('actor'), byId = by('id')
function requireValid(ok,reason='同步資料格式不正確。') {
  if (!ok) throw new TypeError(reason)
}
function checkUUID(id) {
  requireValid(typeof id === 'string' && uuid.test(id),'文件或裝置識別碼無效。')
}
function checkId(id) {
  if (id !== 'title' && id !== 'template') checkUUID(id)
}
function checkValue(value) {
  requireValid(value === null || (typeof value === 'string' && value.length <= 150000),'欄位必須是文字或刪除記號，文字上限為 150000 字元。')
}
// Strict JSON records and dense arrays only. Never read inherited values, extra
// attributes or getters. Imported keys are not used as object property names.
function dataKey(obj,key) {
  const d = Object.getOwnPropertyDescriptor(obj,key)
  requireValid(d && d.enumerable && owns(d,'value'))
}
function record(obj,keys) {
  requireValid(obj && typeof obj === 'object' && !Array.isArray(obj))
  const proto = Object.getPrototypeOf(obj)
  requireValid((proto === null || proto === Object.prototype) && Reflect.ownKeys(obj).length === keys.length)
  for (const key of keys) dataKey(obj,key)
}
function array(list) {
  requireValid(Array.isArray(list) && Object.getPrototypeOf(list) === Array.prototype)
  requireValid(Reflect.ownKeys(list).length === list.length+1)
  for (let i=0; i<list.length; ++i) dataKey(list,i)
  return list
}
function readClock(dots) {
  const actors = new Set(), clock = []
  for (const dot of array(dots)) {
    requireValid(dot && typeof dot === 'object')
    const active = live(dot)
    record(dot, active ? ['actor','counter','value'] : ['actor','counter'])
    const {actor,counter} = dot
    checkUUID(actor)
    requireValid(!actors.has(actor) && Number.isSafeInteger(counter) && counter > 0,'裝置版本號重複或無效。')
    actors.add(actor)
    if (active) checkValue(dot.value)
    clock.push(active ? {actor,counter,value:dot.value} : {actor,counter})
  }
  requireValid(clock.some(live),'欄位缺少有效版本或刪除記號。')
  return clock.sort(byActor)
}
export function emptyBook(docId) {
  checkUUID(docId)
  return {format:1,docId,items:[]}
}
export function validateBook(book) {
  record(book,['format','docId','items'])
  requireValid(book.format === 1,'不支援這個同步格式。')
  const result = emptyBook(book.docId), ids = new Set()
  for (const item of array(book.items)) {
    record(item,['id','clock'])
    checkId(item.id)
    requireValid(!ids.has(item.id),'同步檔有重複的欄位。')
    ids.add(item.id)
    result.items.push({id:item.id,clock:readClock(item.clock)})
  }
  result.items.sort(byId)
  return result
}
function candidates(item) {
  return [...new Set(item.clock.filter(live).map(dot=>dot.value))]
}
export function versions(book,id) {
  checkId(id)
  const item = validateBook(book).items.find(x=>x.id===id)
  return item ? candidates(item) : []
}
export function versionMap(book) {
  return new Map(validateBook(book).items.map(item=>[item.id,candidates(item)]))
}
export function writeValue(book,id,value,actor) {
  return writeMany(book,[{id,value}],actor)
}
export function writeMany(book,changes,actor) {
  checkUUID(actor)
  const output = validateBook(book)
  const items = new Map(output.items.map(item=>[item.id,item]))
  const seen = new Set()
  for (const change of array(changes)) {
    record(change,['id','value'])
    const {id,value} = change
    checkId(id)
    checkValue(value)
    requireValid(!seen.has(id),'同一批更新不可重複寫入相同欄位。')
    seen.add(id)
    let next = 1
    const clock = []
    for (const dot of items.get(id)?.clock ?? []) {
      if (dot.actor === actor) next = dot.counter+1
      else clock.push({actor:dot.actor,counter:dot.counter})
    }
    requireValid(Number.isSafeInteger(next),'裝置版本號超出上限。')
    clock.push({actor,counter:next,value})
    items.set(id,{id,clock:clock.sort(byActor)})
  }
  output.items = [...items.values()].sort(byId)
  return output
}
function joinClocks(left,right) {
  const dots = new Map(left.map(d=>[d.actor,d]))
  for (const d of right) {
    const prev = dots.get(d.actor)
    if (!prev || d.counter > prev.counter) dots.set(d.actor,d)
    else if (d.counter === prev.counter) {
      // If one replica has observed AND retired a dot, it stays retired.
      if (live(prev) && live(d)) requireValid(prev.value===d.value,'同一裝置與版本號出現不同內容，無法合併。')
      else if (!live(d)) dots.set(d.actor,d)
    }
  }
  const clock = [...dots.values()].sort(byActor)
  requireValid(clock.some(live),'同步版本的因果關係矛盾。')
  return clock
}
export function mergeBooks(a,b) {
  const output = validateBook(a), other = validateBook(b)
  requireValid(output.docId===other.docId,'不同文件無法合併。')
  const items = new Map(output.items.map(item=>[item.id,item]))
  for (const item of other.items) {
    const previous = items.get(item.id)
    if (previous) previous.clock = joinClocks(previous.clock,item.clock)
    else items.set(item.id,item)
  }
  output.items = [...items.values()].sort(byId)
  return output
}
