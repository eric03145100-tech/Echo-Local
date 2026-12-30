// Compatibility for the bundled PDF.js in older WebViews. Only fill missing
// operations while PDF.js is active. Concurrent imports share one lease.
let readers=0
const restore=[]
function add(target,name,value){
  if(name in target)return
  Object.defineProperty(target,name,{value,writable:true,configurable:true})
  restore.push(()=>{if(target[name]===value)delete target[name]})
}
function prepare(){
  for(const proto of [Map.prototype,WeakMap.prototype]){
    add(proto,'getOrInsertComputed',function(key,make){
      if(!this.has(key))this.set(key,make(key))
      return this.get(key)
    })
    add(proto,'getOrInsert',function(key,value){
      if(!this.has(key))this.set(key,value)
      return this.get(key)
    })
  }
  add(Uint8Array.prototype,'toHex',function(){
    return Array.from(this,x=>x.toString(16).padStart(2,'0')).join('')
  })
  // PDF.js sums byte counts and glyph widths. This fallback is scoped to PDF import.
  add(Math,'sumPrecise',values=>{let n=0;for(const v of values)n+=v;return n})
  add(Promise,'try',(fn,...args)=>new Promise(resolve=>resolve(fn(...args))))
  add(Promise,'withResolvers',()=>{
    let resolve,reject
    const promise=new Promise((yes,no)=>{resolve=yes;reject=no})
    return {promise,resolve,reject}
  })
}
// The module worker owns its realm. The fallback worker in the page shares the lease.
if(typeof document==='undefined')prepare()

export async function readPdf(file,onPage){
  let task
  try{
    if(++readers===1)prepare()
    const lib=await import('./pdf.min.mjs')
    lib.GlobalWorkerOptions.workerSrc=new URL('./pdf-load.mjs',import.meta.url).href
    task=lib.getDocument({data:await file.arrayBuffer(),isEvalSupported:false})
    const doc=await task.promise
    for(let i=1;i<=doc.numPages;i++){
      const p=await doc.getPage(i)
      const canvas=document.createElement('canvas')
      try{
        const v=p.getViewport({scale:1})
        const viewport=p.getViewport({scale:Math.min(2,1350/Math.max(v.width,v.height))})
        canvas.width=viewport.width; canvas.height=viewport.height
        await p.render({canvasContext:canvas.getContext('2d'),viewport}).promise
        const {items}=await p.getTextContent()
        const text=items.map(x=>(x.str||'')+(x.hasEOL?'\n':'')).join('').trim()
        await onPage(i,doc.numPages,canvas,text)
      }finally{
        p.cleanup()
        canvas.width=canvas.height=0
      }
    }
  }finally{
    try{await task?.destroy()}finally{
      if(--readers===0)for(const undo of restore.splice(0))undo()
    }
  }
}
