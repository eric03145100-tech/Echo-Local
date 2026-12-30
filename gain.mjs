// One 16 kHz mono block at a time. No write to the input or length change.
const frame=320
const k=Math.tan(Math.PI*85/16000), b=1/(1+Math.SQRT2*k+k*k)
const a1=2*(k*k-1)*b, a2=(1-Math.SQRT2*k+k*k)*b
const clamp=x=>Math.min(1,Math.max(0,x))
export function measure(x){
 let peak=0,energy=0,run=0,clipped=false
 for(let i=0;i<x.length;i++){
  const a=Math.abs(x[i])
  peak=Math.max(a,peak);energy+=a*a
  run=a>.995?run+1:0
  if(run>=3)clipped=true
 }
 return {peak,rms:Math.sqrt(energy/Math.max(1,x.length)),clipped}
}
export function enhance(pcm,mode){
 if(!pcm?.length||![12,24].includes(mode))return pcm
 const maxGain=10**(mode/20)
 const out=new Float32Array(pcm.length),count=Math.ceil(out.length/frame)
 const rms=new Float32Array(count),peaks=new Float32Array(count),crossings=new Uint16Array(count)
 // Second order Butterworth high pass, then a 20 ms level envelope.
 let x1=0,x2=0,y1=0,y2=0
 for(let f=0;f<count;f++){
  let power=0,peak=0
  const start=f*frame,end=Math.min(start+frame,out.length)
  for(let i=start;i<end;i++){
   const x=Number.isFinite(pcm[i])?pcm[i]:0
   const y=b*(x-2*x1+x2)-a1*y1-a2*y2
   x2=x1;x1=x;y2=y1;y1=y
   if(i>start&&(y>=0)!==(out[i-1]>=0))crossings[f]++
   out[i]=y;power+=y*y;peak=Math.max(peak,Math.abs(y))
  }
  rms[f]=Math.sqrt(power/(end-start));peaks[f]=peak
 }
 const levels=rms.slice().sort()
 // Estimate steady room noise from quieter frames. Don't raise it during pauses.
 const floor=Math.max(.00018,levels[Math.floor(.15*count)])
 const gain=new Float32Array(count)
 for(let f=0;f<count;f++){
  let here=0,near=0,peak=0
  for(let j=Math.max(0,f-12);j<Math.min(count,f+8);j++){
   near=Math.max(near,rms[j])
   if(Math.abs(j-f)<=2){here=Math.max(here,rms[j]);peak=Math.max(peak,peaks[j])}
  }
  let voice=clamp((here/floor-1.35)/1.65)
  // A sustained voiced tone might have no pauses. Preserve its low crest factor.
  if(rms[f]>.0005&&peaks[f]<rms[f]*1.85&&crossings[f]>=5&&crossings[f]<=60)voice=1
  const target=Math.min(maxGain,.1/Math.max(.0001,near))
  const desired=Math.min(.89/Math.max(.001,peak),.65+voice*(target-.65))
  gain[f]=!f?desired:gain[f-1]+(desired-gain[f-1])*(desired<gain[f-1] ? .66 : .38)
 }
 // Interpolate changes and anticipate loud transients. Return to dry at block edges.
 for(let f=0;f<count;f++){
  const start=f*frame,end=Math.min(start+frame,out.length)
  const from=gain[Math.max(0,f-1)],step=(gain[f]-from)/frame
  for(let i=start;i<end;i++){
   const mix=Math.min(1,i/80,(out.length-i-1)/80)
   const y=out[i]*(from+step*(i-start))*mix+(Number.isFinite(pcm[i])?pcm[i]:0)*(1-mix)
   const a=Math.abs(y)
   out[i]=a<=.89?y:Math.sign(y)*(.89+.05*Math.tanh((a-.89)/.05))
  }
 }
 return out
}

export function mountGain({$,wav,link,active,modeLocked}){
 const panel=document.createElement('div')
 panel.id='voiceGain'
 panel.innerHTML='<div><strong>人聲增益</strong><small>本機處理，保留原音</small></div><div id="gainModes" role="group" aria-label="人聲增益"><button data-db="0">原音</button><button data-db="12">一般</button><button data-db="24">遠距</button></div><small id="gainHelp"></small><div id="gainResult" role="status"></div>'
 $('audiofile').closest('section').querySelector('h2').after(panel)
 const buttons=[...panel.querySelectorAll('button')],help=$('gainHelp'),result=$('gainResult'),player=$('play')
 panel.after(player)
 let mode=0,origin=null,enhanced='',serial=0,preview=false,quiet=0,held=0,position=0
 const title=()=>mode===24?'遠距':'一般'
 function show(){
  for(const btn of buttons)btn.setAttribute('aria-pressed',String(+btn.dataset.db===mode))
  help.textContent=mode?title()+'最多放大 '+mode+' dB，停頓時減少增益。新的初稿與重新轉寫會套用，請先調低播放音量。':'聲音小可選「一般」，距離較遠再試「遠距」。原音與備份不變。'
 }
 function source(url){
  if(!url||player.getAttribute('src')===url)return
  if(player.readyState)position=player.currentTime
  player.pause()
  player.src=url
  player.playbackRate=Number($('rate').value)
  player.onloadedmetadata=()=>{if(player.src===url&&position>0&&position<player.duration)player.currentTime=position}
 }
 function clear(){
  serial++
  if(enhanced)URL.revokeObjectURL(enhanced)
  enhanced='';preview=false
  result.replaceChildren()
 }
 function reset(){
  clear();origin=null;position=0;quiet=held=0;player.onloadedmetadata=null
 }
 async function render(){
  const ticket=++serial
  if(!origin||!mode||active())return
  const {blob,url}=origin
  const blocks=[]
  let clipped=false,loudest=0,bytes=0
  result.textContent='正在調整音量，選原音可取消。'
  try{
   for(let i=44;i<blob.size;i+=384000){
    const data=new Int16Array(await blob.slice(i,i+384000).arrayBuffer())
    if(ticket!==serial)return
    const raw=Float32Array.from(data,x=>x/32768),stats=measure(raw)
    clipped||=stats.clipped
    loudest=Math.max(loudest,stats.peak)
    const adjusted=enhance(raw,mode)
    const part=Int16Array.from(adjusted,x=>Math.round(32767*x))
    blocks.push(new Blob([part]));bytes+=part.byteLength
    if(blocks.length%5===0)result.textContent='正在調整音量 '+Math.floor(100*bytes/(blob.size-44))+'% · 選原音可取消'
   }
   if(ticket!==serial)return
   if(!loudest){result.textContent='這段沒有收到聲音，已保留原音。';return}
   if(bytes!==blob.size-44)throw Error('長度不符')
   result.replaceChildren()
   const compare=document.createElement('button')
   const status=document.createElement('small')
   const name=title()+'增益'
   result.append(compare)
   enhanced=link(result,name+'.wav',wav(blocks)).href
   preview=true
   function listen(){
    source(preview?enhanced:url)
    compare.textContent=preview?'對照原音':'回聽增益'
    status.textContent='已選'+(preview?name:'原音')+'。'+(clipped?'原音可能已破音，增益無法還原失真。':'按播放，從原位置回聽。')
   }
   compare.onclick=()=>{preview=!preview;listen()}
   result.append(status)
   listen()
  }catch{
   if(ticket===serial){source(url);clear();result.textContent='無法產生增益副本，請改用較短的錄音。原音已保留。'}
  }
 }
 for(const btn of buttons)btn.onclick=()=>{
  if(active()||modeLocked()){help.textContent='請等錄音或轉寫結束後再選擇。';return}
  mode=+btn.dataset.db
  if(origin)source(origin.url)
  clear();show();render()
 }
 show()
 return {
  reset,
  attach(blob,url){reset();origin={blob,url};show();render()},
  prepare(pcm){return enhance(pcm,mode)},
  recording(){
   quiet=held=0
   if(origin)source(origin.url)
   clear()
   $('lamp').textContent='錄音中'+(mode?' · '+title()+'增益':'')
  },
  level(pcm){
   const {rms,peak,clipped}=measure(pcm)
   held=clipped?10:Math.max(0,held-1)
   quiet=rms<.005?quiet+1:0
   const label=held?'可能破音':quiet>=12?(mode?'聲音小 · 增益開':'聲音小'):(mode?title()+'增益':'')
   $('lamp').textContent='錄音中'+(label?' · '+label:'')
   return peak
  }
 }
}
