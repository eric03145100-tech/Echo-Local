// Parallel encoded stream for engines that suspend the Web Audio callback.
export function safety({put,get,keys,remove,ui,recover}){
 let rec=null,session=null,hidden=null,clock=0,flag=false
 function begin(stream,s){
  if(!window.MediaRecorder)return
  try{
   const r=new MediaRecorder(stream,{audioBitsPerSecond:64000})
   const meta={id:'bk-'+crypto.randomUUID(),title:s.title||s.template,at:Date.now(),size:0,type:r.mimeType}
   let i=0,chain=Promise.resolve()
   const start=s.length
   const header={id:s.id,title:meta.title,role:s.role,industry:s.industry,field:s.field,course:s.course,campus:s.campus,template:s.template,folder:s.folder,lang:s.lang}
   r.onstop=async()=>{
    await chain
    if(!meta.n||!meta.gap)return
    try{
     const blocks=[]
     for(let j=0;j<meta.n;j++){let block=await get(meta.id+':'+j);if(!block)throw Error('缺少備援區段');blocks.push(block)}
     const data=await new Blob(blocks,{type:meta.type}).arrayBuffer()
     const ac=new OfflineAudioContext(1,1,16000)
     const audio=await ac.decodeAudioData(data)
     if(audio.duration>meta.primary+1)await recover(header,audio.getChannelData(0),start)
     else ui('未能補足中斷，請核對本機備援。')
    }catch{ui('自動復原失敗，請至音檔下載本機備援。')}
   }
   r.ondataavailable=e=>{
    if(!e.data.size)return
    const j=i++
    chain=chain.then(async()=>{
     await put(meta.id+':'+j,e.data)
     meta.size+=e.data.size;meta.n=j+1;meta.type=e.data.type||r.mimeType
     await put(meta.id,meta)
    }).catch(()=>ui('備援收音儲存失敗，請確認可用空間。'))
   }
   r.onerror=()=>ui('備援收音異常，請檢查主錄音。')
   r.start(5000);rec=r;session=meta;meta.start=start;hidden=null;flag=false
  }catch{rec=null}
 }
 function pause(on){
  if(!rec)return
  if(on&&rec.state==='recording')rec.pause()
  if(!on&&rec.state==='paused')rec.resume()
 }
 function visibility(t,paused){
  if(document.hidden){
   if(rec?.state==='recording')try{rec.requestData()}catch{}
   hidden=paused?null:Date.now();clock=t
  }else if(hidden!=null){
   const gap=(Date.now()-hidden)/1000-(t-clock);hidden=null
   if(gap>1.5){flag=true;return Math.round(gap)}
  }
  return 0
 }
 function end(t){
  if(session){session.gap=flag;session.primary=t-session.start}
  if(rec&&rec.state!=='inactive')rec.stop()
  rec=null;session=null;hidden=null
  return flag
 }
 async function list(container){
  const entries=await Promise.all((await keys()).filter(k=>k.startsWith('bk-')&&!k.includes(':')).map(get))
  container.replaceChildren()
  if(!entries.length)container.textContent='尚無本機備援。'
  for(let item of entries.filter(Boolean).sort((a,b)=>b.at-a.at)){
   const row=document.createElement('div'),save=document.createElement('button'),del=document.createElement('button')
   row.className='item';row.textContent=item.title+' · '+new Date(item.at).toLocaleString()+' · '+(item.size/1048576).toFixed(2)+' MB '
   save.textContent='下載備援';del.textContent='移除備援'
   save.onclick=async()=>{
    let blocks=[]
    for(let j=0;j<item.n;j++){const b=await get(item.id+':'+j);if(!b)return ui('備援不完整。');blocks.push(b)}
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob(blocks,{type:item.type}))
    a.download='Echo-'+item.at+(item.type.includes('mp4')?'.m4a':item.type.includes('ogg')?'.ogg':'.webm')
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
   }
   del.disabled=item.id===session?.id
   del.onclick=async()=>{if(item.id===session?.id||!confirm('移除這一份本機備援？主錄音會保留。'))return
    for(let j=0;j<item.n;j++)await remove(item.id+':'+j)
    await remove(item.id);row.remove()
   }
   row.append(save,del);container.append(row)
  }
 }
 return {begin,pause,end,visibility,list}
}
