import './sha256.js'
import {networkOn,networkSession,serviceFetch,offlineMessage} from './network.js'

const MiB=1024*1024, namespace='echo-gguf-v1', active=new Set()
const unsupported='此瀏覽器無法安全地串流儲存模型，需要支援 OPFS 或 IndexedDB 檔案儲存的瀏覽器。'
const full='空間不足，已保留錄音所需的空間。請先清理其他檔案。'
const broken='模型內容與指定版本不符，未採用。'
function name(m){
 if(!/^[A-Za-z0-9._-]{1,100}$/.test(m.id)||!/^[a-f0-9]{64}$/i.test(m.sha)||
    !Number.isSafeInteger(m.size)||m.size<=0)throw Error('模型資訊不完整。')
 return m.id+'-'+m.sha.toLowerCase()+'.gguf'
}
// Older WebKit may expose an OPFS directory without writable handles. Keep
// 4 MiB Blob records on disk, never a collection of model-sized ArrayBuffers.
const blockSize=4*MiB
let opening
async function idbFolder(create){
 if(!globalThis.indexedDB){if(create)throw Error(unsupported);return null}
 opening??=new Promise((resolve,reject)=>{
  const r=indexedDB.open(namespace+'-blocks',1)
  r.onupgradeneeded=()=>r.result.createObjectStore('blocks')
  r.onsuccess=()=>{r.result.onversionchange=()=>{r.result.close();opening=null};resolve(r.result)}
  r.onerror=()=>reject(Error(unsupported))
 })
 let db
 try{db=await opening}catch(e){opening=null;if(create)throw e;return null}
 const transaction=(write,fn)=>new Promise((ok,no)=>{
  const t=db.transaction('blocks',write?'readwrite':'readonly')
  const request=fn(t.objectStore('blocks'))
  t.oncomplete=()=>ok(request?.result)
  t.onabort=()=>no(t.error||Error(unsupported))
 })
 if(create){
  // Private browsing modes can allow IndexedDB but reject Blob storage.
  try{await transaction(true,s=>{s.put(new Blob(['test']),'probe');s.delete('probe')})}
  catch(e){if(e.name==='QuotaExceededError')throw e;throw Error(unsupported)}
 }
 const range=(key,start=0)=>IDBKeyRange.bound([key,start],[key,Number.MAX_SAFE_INTEGER])
 const removeEntry=key=>transaction(true,s=>s.delete(range(key)))
 async function bytes(key){
  const entry=await transaction(false,s=>s.openCursor(range(key),'prev'))
  return entry?entry.key[1]+entry.value.size:0
 }
 function getFileHandle(key){
  return {
   async getFile(){
    const parts=await transaction(false,s=>s.getAll(range(key)))
    if(!parts.length)throw new DOMException('尚未下載','NotFoundError')
    // The File constructor references stored Blobs. No getAll() of raw byte arrays.
    return new File(parts,key,{type:'application/octet-stream'})
   },
   async createWritable(){
    let offset=0,used=0,buffer=new Uint8Array(blockSize),failed=false
    async function flush(){
     if(!used||failed)return
     const part=new Blob([buffer.subarray(0,used)])
     try{
      await transaction(true,s=>{
       // Replace the old prefix atomically only when new bytes are ready.
       if(!offset)s.delete(range(key))
       return s.put(part,[key,offset])
      })
     }catch(e){failed=true;throw e}
     offset+=used;used=0
    }
    return {
     async seek(pos){offset=pos},
     async truncate(){offset=0;used=0},
     async write(data){
      for(let i=0;i<data.byteLength;){
       // Hold the last block until the complete digest has been verified.
       if(used===blockSize)await flush()
       const n=Math.min(data.byteLength-i,blockSize-used)
       buffer.set(data.subarray(i,i+n),used);used+=n;i+=n
      }
     },
     async abort(){used=0;buffer=null},
     async close(){await flush();buffer=null}
    }
   }
  }
 }
 return {getFileHandle,removeEntry,bytes}
}
async function folder(create=false){
 if(!navigator.storage?.getDirectory||!globalThis.FileSystemFileHandle?.prototype.createWritable)return idbFolder(create)
 try{
  const root=await navigator.storage.getDirectory()
  return await root.getDirectoryHandle(namespace,{create})
 }catch(error){
  if(!create&&error.name==='NotFoundError')return null
  return idbFolder(create)
 }
}
async function read(dir,key){
 if(!dir)return null
 try{return await (await dir.getFileHandle(key)).getFile()}
 catch(e){if(e.name==='NotFoundError')return null;throw e}
}
async function erase(dir,key){
 if(!dir)return
 try{await dir.removeEntry(key)}catch(e){if(e.name!=='NotFoundError')throw e}
}
async function exclusive(key,task){
 const busy='正在處理這個模型，請稍後再試。'
 if(active.has(key))throw Error(busy)
 active.add(key)
 try{
  if(navigator.locks?.request)return await navigator.locks.request(namespace+':'+key,{ifAvailable:true},lock=>{
   if(!lock)throw Error(busy)
   return task()
  })
  return await task()
 }catch(error){
  if(error.name==='QuotaExceededError')throw Error(full)
  throw error
 }finally{active.delete(key)}
}
async function space(bytes){
 if(!navigator.storage?.estimate)throw Error('無法檢查空間，為保護錄音已暫停下載。')
 const {quota,usage}=await navigator.storage.estimate()
 if(!Number.isFinite(quota-usage)||quota-usage<bytes+Math.max(128*MiB,Math.min(1024*MiB,quota*.05)))throw Error(full)
}
async function hashFile(file,check=()=>{}){
 const h=await globalThis.hashwasm.createSHA256()
 h.init()
 if(!file)return h
 const reader=file.stream().getReader()
 try{
  for(;;){
   check()
   const {done,value}=await reader.read()
   if(done)break
   h.update(value)
  }
 }finally{await reader.cancel().catch(()=>{})}
 return h
}
export async function cachedSize(m){
 const dir=await folder(),key=name(m)
 return dir?.bytes?dir.bytes(key):(await read(dir,key))?.size||0
}
export async function modelFile(m){
 const file=await read(await folder(),name(m))
 if(!file||file.size!==m.size)return null
 return (await hashFile(file)).digest()===m.sha.toLowerCase()?file:null
}
export async function removeModel(m){
 const key=name(m)
 await exclusive(key,async()=>erase(await folder(),key))
}
export async function downloadModel(m,signal,onBytes=()=>{}){
 const key=name(m),sha=m.sha.toLowerCase(),url=m.url,size=m.size
 // Only immutable, public model assets. Never send app content, cookies, a token or a referrer.
 if(!/^https:\/\/huggingface\.co\/[\w.-]+\/[\w.-]+\/resolve\/[a-f0-9]{40}\/[\w.-]+\.gguf$/i.test(url)||
    new URL(url).href!==url)throw Error('需要固定版本的 Hugging Face GGUF 網址。')
 if(!networkOn())throw Error(offlineMessage)
 const gate=networkSession()
 function check(){
  if(signal?.aborted||gate.aborted||!networkOn())throw new DOMException('下載已停止。','AbortError')
 }
 return exclusive(key,async()=>{
  check()
  const dir=await folder(true)
  let prefix=await read(dir,key)
  if(prefix?.size>=size){
   if(prefix.size===size&&(await hashFile(prefix,check)).digest()===sha){
    check();onBytes(size);return prefix
   }
   await erase(dir,key);prefix=null
  }
  // OPFS may stage a second copy of the prefix until close(), so require room
  // for the entire new file in addition to existing files and recording space.
  await space(dir.bytes?size-(prefix?.size||0):size)
  let offset=prefix?.size||0,hasher=await hashFile(prefix,check)
  const handle=await dir.getFileHandle(key,{create:true})
  if(!handle.createWritable)throw Error(unsupported)
  let writer,reader,discard=false,noRange=false,nextCheck=offset+32*MiB
  const cancel=()=>{reader?.cancel().catch(()=>{})}
  signal?.addEventListener('abort',cancel)
  gate.addEventListener('abort',cancel)
  try{
   check()
   onBytes(offset)
   while(offset<size){
    check()
    const resume=offset>0&&!noRange
    const response=await serviceFetch(url,{credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',signal,
     headers:resume?{Range:'bytes='+offset+'-'}:{}})
    if(!response.body)throw Error('無法串流讀取模型。')
    reader=response.body.getReader()
    check()
    let end=size
    if(resume&&(response.status===416||(response.status===206&&!response.headers.get('Content-Range')))){
     // Some CDNs hide Content-Range from browsers. Never append an unverifiable response.
     await reader.cancel();reader=null;noRange=true;continue
    }
    if(response.status===206){
     const match=/^bytes (\d+)-(\d+)\/(\d+)$/i.exec(response.headers.get('Content-Range')||'')
     if(!match||!resume||+match[1]!==offset||+match[3]!==size||+match[2]<offset||+match[2]>=size)
      throw Error('伺服器回傳的續傳範圍不符，已停止下載。')
     end=+match[2]+1
    }else if(response.status===200){
     if(offset){
      offset=0;hasher.init();onBytes(0)
      if(writer){await writer.truncate(0);await writer.seek(0)}
     }
    }else throw Error('模型下載失敗（HTTP '+response.status+'）。')
    const length=response.headers.get('Content-Length')
    if(length!==null&&(!/^\d+$/.test(length)||Number(length)!==end-offset))throw Error('模型回應長度不符。')
    if(!writer){
     writer=await handle.createWritable({keepExistingData:offset>0})
     if(offset)await writer.seek(offset)
    }
    for(;;){
     check()
     const {done,value}=await reader.read()
     check()
     if(done)break
     if(offset+value.byteLength>end){discard=true;throw Error('收到超過預期長度的模型。')}
     for(let pos=0;pos<value.length;pos+=256*1024){
      check()
      const chunk=value.subarray(pos,pos+256*1024)
      if(offset+chunk.byteLength>=nextCheck){await space(Math.min(size-offset,32*MiB));nextCheck=offset+32*MiB;check()}
      await writer.write(chunk)
      hasher.update(chunk);offset+=chunk.byteLength;onBytes(offset)
     }
    }
    reader=null
    if(offset!==end)throw Error('模型下載中斷，稍後可續傳。')
   }
   check()
   if(hasher.digest()!==sha){discard=true;await writer.abort().catch(()=>{});writer=null;await erase(dir,key);throw Error(broken)}
   await writer.close();writer=null
   const file=await handle.getFile()
   if(file.size!==size){await erase(dir,key);throw Error(broken)}
   check()
   return file
  }catch(error){
   cancel()
   if(writer){
    // close commits the last contiguous prefix. abort rolls back to the previous file.
    if(discard||offset===size||offset<=(prefix?.size||0))await writer.abort().catch(()=>{})
    else await writer.close().catch(()=>{})
   }
   check()
   throw error
  }finally{
   signal?.removeEventListener('abort',cancel)
   gate.removeEventListener('abort',cancel)
  }
 })
}
