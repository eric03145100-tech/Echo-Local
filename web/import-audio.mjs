// Store long imports in temporary groups of 12-second PCM blocks. The normal
// recording keys become visible together with the note in a single transaction.
export function stageAudio({put,db,progress}){
  const prefix='echo-import:'+Date.now()+':'+crypto.randomUUID()+':'
  let groups=0,pending=[],count=0
  async function write(samples){
    pending.push(samples)
    count++
    if(pending.length===12){
      const block=pending
      pending=[]
      await put(prefix+groups++,block)
    }
  }
  function commit(store,id){
    let group=0,index=0
    function copy(parts){
      for(const part of parts)store.put(part,id+':'+index++)
      progress('正在儲存音軌 '+Math.round(index/count*100)+'%')
    }
    function next(){
      if(group===groups){
        if(pending.length)copy(pending)
        return
      }
      const key=prefix+group++
      store.get(key).onsuccess=event=>{
        const parts=event.target.result
        if(!parts){store.transaction.abort();return}
        store.delete(key)
        copy(parts)
        next()
      }
    }
    next()
  }
  async function discard(){
    if(!groups)return
    const tx=db.transaction('data','readwrite')
    tx.objectStore('data').delete(IDBKeyRange.bound(prefix,prefix+'\uffff'))
    await new Promise(resolve=>{tx.oncomplete=tx.onabort=resolve})
  }
  return {write,commit,discard,get count(){return count}}
}

// Clean up incomplete staging data from a closed/crashed tab. Active imports
// have a separate random prefix; an ordinary recording never uses this range.
export function clearAbandonedAudio(db){
  const tx=db.transaction('data','readwrite')
  tx.objectStore('data').delete(IDBKeyRange.bound('echo-import:','echo-import:'+(Date.now()-86400000)))
}
