export const batch=12*16000
const invalid='無法解碼音軌，請確認檔案完整、沒有加密。'
const memory='裝置可用記憶體不足，請將影音分段後再匯入。'
const unavailable='無法讀取檔案。若在 iCloud 或雲端硬碟，請先下載到裝置再匯入。'
export function checkAbort(signal){
  if(signal.aborted)throw signal.reason||new DOMException('取消匯入','AbortError')
}

// Reject on inactivity, not on total duration. Progress on a long recording
// extends the deadline. Closing the dialog always stops the worker.
function task(signal,start){
  return new Promise((resolve,reject)=>{
    let timer,worker,done=false
    function finish(error,result){
      if(done)return
      done=true
      clearTimeout(timer)
      worker?.terminate()
      signal.removeEventListener('abort',cancel)
      if(error)reject(error)
      else resolve(result)
    }
    const cancel=()=>finish(signal.reason||new DOMException('取消匯入','AbortError'))
    const watch=(ms=30000,message='音軌讀取逾時，請確認檔案已下載到裝置後重試。')=>{
      clearTimeout(timer)
      timer=setTimeout(()=>finish(new DOMException(message,'TimeoutError')),ms)
    }
    if(signal.aborted)return cancel()
    signal.addEventListener('abort',cancel,{once:true})
    try{
      worker=start(finish,watch,()=>done)
    }catch(e){finish(e)}
  })
}

function decodeLocal(file,signal,progress,write){
  return task(signal,(finish,watch,done)=>{
    const worker=new Worker(new URL('./decode-worker.mjs?v=1.0.2',import.meta.url),{type:'module'})
    let length=0,highest=0
    watch(20000,'載入解碼器逾時，請檢查連線後重新開啟 Echo。')
    worker.onerror=e=>{e.preventDefault();finish(Error('無法載入解碼器，請重新開啟 Echo 後再試。'))}
    worker.onmessageerror=()=>finish(Error(invalid))
    worker.onmessage=async ({data})=>{
      if(done())return
      try{
        if(data.count){
          const {offset,count}=data
          if(offset<0||count>131072||offset+count>file.size)throw Error(invalid)
          const end=offset+count
          if(end>highest){highest=end;watch(30000,unavailable)}
          let bytes
          try{bytes=await file.slice(offset,end).arrayBuffer()}catch{throw Error(unavailable)}
          if(done())return
          if(bytes.byteLength!==count)throw Error(unavailable)
          worker.postMessage(new Uint8Array(bytes),[bytes])
        }else if(data.samples){
          watch()
          await write(data.samples)
          if(done())return
          length+=data.samples.length
          progress(length/16000)
          worker.postMessage(null)
        }else if(data.status===3)finish(new RangeError(memory))
        else if(data.status===1&&!length)finish(null,0)
        else if(data.status===0&&length)finish(null,length)
        else finish(Error(invalid))
      }catch(e){finish(e)}
    }
    worker.postMessage({size:file.size})
    return worker
  })
}

function nativeBuffer(file,signal){
  return task(signal,(finish,watch,done)=>{
    const Context=globalThis.OfflineAudioContext||globalThis.webkitOfflineAudioContext
    const context=new Context(1,1,16000)
    watch(12000)
    file.arrayBuffer().then(bytes=>{
      if(done())return
      // Support both callback and promise implementations of Web Audio.
      const ok=buffer=>finish(null,buffer)
      const fail=()=>finish(Error(invalid))
      context.decodeAudioData(bytes,ok,fail)?.then(ok,fail)
    }).catch(()=>finish(Error(unavailable)))
  })
}

async function decodeNative(file,signal,progress,write){
  const decoded=await nativeBuffer(file,signal)
  checkAbort(signal)
  if(!decoded?.length||!decoded.numberOfChannels||decoded.sampleRate!==16000)throw Error(invalid)
  const channels=Array.from({length:decoded.numberOfChannels},(_,i)=>decoded.getChannelData(i))
  for(let start=0;start<decoded.length;start+=batch){
    checkAbort(signal)
    const pcm=new Int16Array(Math.min(batch,decoded.length-start))
    for(let i=0;i<pcm.length;i++){
      let sum=0
      for(const channel of channels)sum+=channel[start+i]
      pcm[i]=Math.round(Math.max(-1,Math.min(1,sum/channels.length))*32767)
    }
    await write(pcm)
    progress((start+pcm.length)/16000)
  }
  return decoded.length
}

// The notebook supplies an incremental writer. The lightweight player
// can also request a complete array of chunks for making a playback Blob.
export async function decodeMedia(file,signal,progress=()=>{},writer){
  checkAbort(signal)
  if(!file.size)throw Error('檔案是空的。若在雲端，請先完整下載到裝置再試。')
  const chunks=[]
  let emitted=false
  const write=pcm=>{
    emitted=true
    return writer?writer(pcm):chunks.push(pcm)
  }
  const isM4A=/\.m4a$/i.test(file.name)||/^audio\/(x-m4a|mp4)/i.test(file.type)
  // Small voice memos can start immediately without a worker download.
  // Avoid a whole-file Web Audio allocation for long compressed recordings.
  const first=isM4A&&file.size<=8*1024*1024?decodeNative:decodeLocal
  const second=first===decodeNative?decodeLocal:decodeNative
  let length
  try{length=await first(file,signal,progress,write)}
  catch(e){
    checkAbort(signal)
    // Do not append a partial decode twice, or retry a storage failure.
    if(emitted||e instanceof RangeError||file.size>128*1024*1024)throw e
    progress(0,second===decodeLocal?'正在改用內建解碼器…':'正在改用裝置解碼器…')
    try{length=await second(file,signal,progress,write)}
    catch(other){
      checkAbort(signal)
      if(!emitted&&first===decodeLocal&&other.message===invalid)throw e
      throw other
    }
  }
  checkAbort(signal)
  return writer?length:chunks
}
