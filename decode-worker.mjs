// One worker per import. Only the chosen local file is available to the decoder.
import EchoDecoder from './codec/decoder.mjs'

self.onmessage=async ({data:file})=>{
  try{
    const reader=new FileReaderSync()
    const decoder=await EchoDecoder({
      read(offset,count){
        return new Uint8Array(reader.readAsArrayBuffer(file.slice(offset,offset+count)))
      },
      pcm(samples){self.postMessage({samples},[samples.buffer])},
      printErr(){} // FFmpeg diagnostics can include private file metadata.
    })
    self.postMessage({status:decoder._decode(file.size)})
  }catch(e){
    self.postMessage({status:e instanceof RangeError?3:2})
  }
}
