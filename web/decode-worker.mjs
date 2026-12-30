// The selected File stays with the page. Asyncify suspends FFmpeg until
// each range or PCM acknowledgement arrives. At most one request is pending.
import EchoDecoder from './codec/decoder.mjs?v=1.0.2'

let resume
function request(data,transfer=[]){
  return new Promise(resolve=>{
    resume=resolve
    self.postMessage(data,transfer)
  })
}
self.onmessage=async ({data})=>{
  if(resume){
    const complete=resume
    resume=null
    complete(data)
    return
  }
  try{
    const decoder=await EchoDecoder({
      locateFile:name=>new URL('./codec/'+name+'?v=1.0.2',import.meta.url).href,
      read:(offset,count)=>request({offset,count}),
      pcm:samples=>request({samples},[samples.buffer]),
      printErr(){} // Diagnostics may contain private metadata.
    })
    const status=await decoder.ccall('decode','number',['number'],[data.size],{async:true})
    self.postMessage({status})
  }catch(e){
    self.postMessage({status:e instanceof RangeError?3:2})
  }
}
