// Dedicated browser worker client. Only a loopback helper explicitly started by the user.
const base='http://127.0.0.1:8769'
const missing='本機台語助手無法連線。請在同一台電腦啟動助手，確認允許本機連線與目前網站來源。手機可下載原音，再到電腦匯入。'
async function call(body,signal){
 const ctrl=new AbortController(),abort=()=>ctrl.abort()
 if(signal?.aborted)throw new DOMException('已取消','AbortError')
 signal?.addEventListener('abort',abort,{once:true})
 const timer=setTimeout(abort,body?240000:5000)
 try{
  let r,data
  try{
   const headers={'X-Echo-Taigi':'1'}
   if(body)headers['Content-Type']='application/octet-stream'
   r=await fetch(base+(body?'/v1/taigi':'/v1/ready'),{method:body?'POST':'GET',body,headers,
    credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',signal:ctrl.signal})
   data=await r.json()
  }catch(e){
   if(signal?.aborted)throw new DOMException('已取消','AbortError')
   throw Error(ctrl.signal.aborted?'本機台語助手回應逾時，請稍後再試。':missing)
  }
  if(r.status===429)throw Error('本機台語助手正忙，請稍後再試。')
  if(data?.protocol!=='echo-taigi-1'||(!body&&!data.ready))throw Error(missing)
  if(!r.ok||body&&typeof data.text!=='string')throw Error('本機台語轉寫未完成，請保留原音再試。')
  return body?data.text.trim():true
 }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort)}
}
export async function taigiReady(signal){return call(undefined,signal)}
export async function transcribeTaigi(pcm,signal){
 if(pcm==null){await taigiReady(signal);return ''}
 if(!(pcm instanceof Float32Array)||pcm.length>480000||!pcm.every(Number.isFinite))
  throw Error('台語助手需要每段 30 秒內、16 kHz 的單聲道音訊。')
 if(pcm.length<1600)return ''
 await taigiReady(signal)
 // Only this exact view is sent. Do not send the rest of a shared backing buffer.
 const bytes=new ArrayBuffer(pcm.length*4),v=new DataView(bytes)
 for(let i=0;i<pcm.length;i++)v.setFloat32(i*4,Math.min(1,Math.max(-1,pcm[i])),true)
 return call(bytes,signal)
}
