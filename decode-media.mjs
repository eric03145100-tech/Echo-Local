const batch=12*16000
const invalid='無法讀取這個音軌。請確認檔案完整、沒有加密，或改用 WAV 或 MP3。'
const memory='裝置可用記憶體不足，請將影音分段後再匯入。'

// Return complete PCM batches only after a successful decode. An empty list
// means a real video with no audio stream, not a damaged or unreadable file.
function decodeLocal(file,signal,progress){
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('./decode-worker.mjs',import.meta.url),{type:'module'})
    const chunks=[]
    let length=0
    function end(status){
      worker.terminate()
      signal.removeEventListener('abort',cancel)
      if(signal.aborted)reject(signal.reason)
      else if(status===3)reject(new RangeError(memory))
      else if(status===1)resolve([])
      else if(status===0&&length)resolve(chunks)
      else reject(Error(invalid))
    }
    const cancel=()=>end(2)
    signal.addEventListener('abort',cancel,{once:true})
    worker.onmessage=({data})=>{
      if(!data.samples)return end(data.status)
      chunks.push(data.samples)
      length+=data.samples.length
      progress(length/16000)
    }
    worker.onerror=e=>{e.preventDefault();end(2)}
    worker.onmessageerror=()=>end(2)
    try{worker.postMessage(file)}catch{end(2)}
  })
}

// A platform codec may support formats missing from this build, or the
// browser may not support module workers. Keep whole-file reads bounded.
async function decodeNative(file,signal){
  const context=new OfflineAudioContext(1,1,16000)
  const buffer=await file.arrayBuffer()
  signal.throwIfAborted()
  const decoded=await context.decodeAudioData(buffer)
  signal.throwIfAborted()
  if(!decoded.length||!decoded.numberOfChannels||decoded.sampleRate!==16000)throw Error(invalid)
  const channels=Array.from({length:decoded.numberOfChannels},(_,i)=>decoded.getChannelData(i))
  const chunks=[]
  for(let start=0;start<decoded.length;start+=batch){
    const pcm=new Int16Array(Math.min(batch,decoded.length-start))
    for(let i=0;i<pcm.length;i++){
      let sum=0
      for(const channel of channels)sum+=channel[start+i]
      pcm[i]=Math.round(Math.max(-1,Math.min(1,sum/channels.length))*32767)
    }
    chunks.push(pcm)
  }
  return chunks
}

export async function decodeMedia(file,signal,progress){
  signal.throwIfAborted()
  if(!file.size)throw Error('檔案是空的，請重新選擇。')
  try{return await decodeLocal(file,signal,progress)}
  catch(e){
    signal.throwIfAborted()
    if(e instanceof RangeError)throw e
    if(file.size<=128*1024*1024){
      try{return await decodeNative(file,signal)}
      catch{signal.throwIfAborted()}
    }
    throw Error(invalid)
  }
}
