// A mono PCM16 stream at 16 kHz. Parts may be 12-second Int16Array
// batches or Blobs assembled from previously saved batches.
export function wav(parts){
  const bytes=parts.reduce((n,part)=>n+(part.byteLength??part.size),0)
  if(bytes>0xffffffff-36)throw new RangeError('音軌超出 WAV 容量，請分段匯入。')
  const header=new DataView(new ArrayBuffer(44))
  const label=(offset,text)=>[...text].forEach((c,i)=>header.setUint8(offset+i,c.charCodeAt(0)))
  label(0,'RIFF')
  header.setUint32(4,bytes+36,true)
  label(8,'WAVEfmt ')
  header.setUint32(16,16,true)
  header.setUint16(20,1,true)
  header.setUint16(22,1,true)
  header.setUint32(24,16000,true)
  header.setUint32(28,32000,true)
  header.setUint16(32,2,true)
  header.setUint16(34,16,true)
  label(36,'data')
  header.setUint32(40,bytes,true)
  return new Blob([header.buffer,...parts],{type:'audio/wav'})
}
