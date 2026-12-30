const css=`
#echoReview{margin:auto;width:min(840px,95vw);height:min(820px,91dvh);max-width:100vw;max-height:var(--usable,100dvh);padding:0;border:0;border-radius:20px;color:var(--ink);background:var(--page);font:16px/1.55 system-ui;overflow:hidden}
#echoReview::backdrop{background:var(--scrim)}
#echoReview[open]{display:grid;grid-template-rows:auto auto minmax(0,1fr) auto}
#echoReview *{box-sizing:border-box;min-width:0}
#echoReview :is(button,select){margin:0;background:var(--paper);color:var(--ink);border:1px solid var(--edge);border-radius:10px;padding:6px 10px;min-height:44px;width:auto;font:inherit;font-size:15px;white-space:nowrap;cursor:pointer}
#echoReview :is(button,select):disabled{opacity:.52;cursor:default}
#echoReview :is(button,input,select):focus-visible{outline:3px solid var(--focus);outline-offset:-3px}
#echoReview .rvBar{display:flex;gap:10px;align-items:center;padding:10px 18px}
#echoReview .rvName{flex:1;font-size:19px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#echoReview .rvFind{padding-top:0;border-bottom:1px solid var(--line)}
#echoReview input[type=search]{width:0;flex:1;min-height:44px;font:inherit;background:var(--paper);padding:7px 10px}
#echoReview button[aria-pressed=true],#echoReview .rvPlay{background:var(--action);color:var(--on-action);border-color:var(--action)}
#echoReview .rvList{overflow:auto;overscroll-behavior:contain;scrollbar-gutter:stable;touch-action:pan-y pinch-zoom;background:var(--paper);padding:0 14px 12px}
#echoReview article{border-bottom:1px solid var(--line);padding:12px 6px;border-left:4px solid transparent;overflow-wrap:anywhere}
#echoReview article[aria-current=true]{background:var(--chosen);border-left-color:var(--accent)}
#echoReview article>div{display:flex;gap:8px;align-items:center}
#echoReview article span{flex:1;font-size:14px;color:var(--muted)}
#echoReview article p{white-space:pre-wrap;margin:6px 2px}
#echoReview article button:first-child{font-variant-numeric:tabular-nums;font-weight:650}
#echoReview mark{background:var(--highlight);color:var(--ink)}
#echoReview .rvFoot{padding:8px 18px 12px;border-top:1px solid var(--line)}
#echoReview .rvFoot .rvBar{padding:0;justify-content:center}
#echoReview .rvMessage{font-size:14px;margin:0;text-align:center;overflow-wrap:anywhere}
#echoReview .rvSeek{font:13px/1.2 system-ui;font-variant-numeric:tabular-nums}
#echoReview input[type=range]{flex:1;width:0;height:38px;padding:0;margin:0;accent-color:var(--accent)}
#echoReview .rvPlay{min-width:74px}
#echoReview .rvList>p{padding:20px;text-align:center}
@media(max-width:610px),(max-height:490px){
 #echoReview{width:100vw;height:var(--usable,100dvh);border-radius:0;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)}
 #echoReview .rvBar{gap:5px;padding:5px 9px}
 #echoReview .rvFind{padding-top:0}
 #echoReview :is(button,select){padding:5px 7px;font-size:14px}
 #echoReview .rvList{padding:0 7px 4px;scrollbar-gutter:auto}
 #echoReview .rvFoot{padding:1px 8px 7px}
 #echoReview .rvPlay{min-width:60px}
 #echoReview .rvName{font-size:17px}
}
@media(max-height:490px) and (min-width:510px){
 #echoReview[open]{grid-template-columns:34% 66%;grid-template-rows:auto minmax(0,1fr) auto}
 #echoReview .rvFind{padding-top:5px}
 #echoReview :is(.rvList,.rvFoot){grid-column:1/-1}
 #echoReview .rvFoot{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:4px 10px}
 #echoReview .rvSeek{flex:1}
 #echoReview .rvMessage:not(:empty){flex-basis:100%}
}
`
export function mountReview({$,get,put,doc,active,clock,open}){
 const audio=$('play')
 const node=(tag,cls,text)=>{
  const n=document.createElement(tag)
  if(cls)n.className=cls
  if(text!=null)n.textContent=text
  return n
 }
 document.head.append(node('style','',css))
 const dialog=node('dialog')
 dialog.id='echoReview';dialog.setAttribute('aria-label','複習')
 document.body.append(dialog)
 open.onclick=async()=>{
  if(dialog.open)return
  const d=doc()
  if(!d||active()){if($('status'))$('status').textContent='請結束錄音後再複習。';return}
  const key='review-position:'+d.id,src=audio.src,duration=Number(d.length)||0
  const playable=!!(src&&d.parts&&duration>0),oldRate=audio.playbackRate,ctrl=new AbortController()
  const valid=()=>dialog.open&&!active()&&doc()===d&&src===audio.src
  const on=(el,name,fn)=>el.addEventListener(name,fn,{signal:ctrl.signal})
  const button=(title,fn,cls)=>{
   const el=node('button',cls,title);el.type='button';el.onclick=fn;return el
  }
  const pressed=(b,yes)=>b.setAttribute('aria-pressed',String(yes))
  const head=node('div','rvBar'),find=node('div','rvBar rvFind'),list=node('div','rvList')
  const query=node('input'),count=node('span'),foot=node('div','rvFoot'),msg=node('p','rvMessage')
  const seek=node('div','rvBar rvSeek'),controls=node('div','rvBar'),progress=node('input'),elapsed=node('span'),rate=node('select')
  const all=[...d.events].sort((a,b)=>(a.t??-1)-(b.t??-1))
  let only=false,follow=true,loop=null,current=null,shown=[],touched=false,saved=-5,frame=0
  head.append(node('strong','rvName','複習 · '+(d.title||'未命名錄音')),count,button('關閉',()=>dialog.close()))
  count.setAttribute('aria-live','polite')
  query.type='search';query.placeholder='搜尋全文';query.setAttribute('aria-label',query.placeholder)
  const stars=button('只看標記',()=>{only=!only;pressed(stars,only);render()})
  const track=button('跟讀',()=>{follow=!follow;pressed(track,follow);if(follow)reveal()})
  track.title='自動捲動至目前段落'
  pressed(stars,false);pressed(track,true)
  find.append(query,stars,track);query.oninput=render
  msg.setAttribute('role','status')
  dialog.replaceChildren(head,find,list,foot)
  foot.append(msg)
  function highlight(el,text,pattern){
   const value=String(text||'')
   if(!pattern){el.textContent=value;return}
   let last=0
   for(const m of value.matchAll(pattern)){
    el.append(value.slice(last,m.index),node('mark','',m[0]))
    last=m.index+m[0].length
   }
   el.append(value.slice(last))
  }
  function render(){
   const q=query.value.trim()
   const pattern=q?new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'gi'):null
   list.replaceChildren();shown=[];current=null
   const frag=document.createDocumentFragment()
   for(let i=0;i<all.length;i++){
    const e=all[i],marked=e.star||e.kind==='重點'
    const label=(marked?'★ ':'')+(e.label||e.kind||'紀錄')
    if(only&&!marked||pattern&&!(label+' '+(e.text||'')).match(pattern))continue
    const row=node('article'),bar=node('div'),tag=node('span'),text=node('p')
    highlight(tag,label,pattern);highlight(text,e.text,pattern)
    const stamp=button(clock(e.t),()=>{stopLoop();jump(e.t);play()})
    stamp.disabled=!playable||!Number.isFinite(e.t)||e.t<0||e.t>=duration
    bar.append(stamp,tag)
    let repeat
    if(!stamp.disabled){
     let end=e.end>e.t?Math.min(duration,e.end):duration
     if(!(e.end>e.t))for(let j=i+1;j<all.length;j++)if(all[j].t>e.t){end=Math.min(end,all[j].t);break}
     if(end-e.t>=.2){
      repeat=button('循環',()=>{
       if(loop?.e===e){stopLoop();return}
       stopLoop();loop={e,end};pressed(repeat,true);jump(e.t);play()
      })
      repeat.setAttribute('aria-label','循環播放 '+clock(e.t)+' 至 '+clock(end))
      pressed(repeat,loop?.e===e);bar.append(repeat)
     }
    }
    row.append(bar,text);frag.append(row);shown.push({e,row,repeat})
   }
   list.append(frag);count.textContent=shown.length+' 筆'
   if(!shown.length)list.append(node('p','',q?'找不到符合的紀錄。':only?'還沒有標記。':'尚無文字紀錄。'))
   list.scrollTop=0;sync(false)
  }
  function stopLoop(){
   if(!loop)return
   const b=shown.find(x=>x.e===loop.e)?.repeat
   if(b)pressed(b,false)
   loop=null;msg.replaceChildren()
  }
  function reveal(){
   if(!current)return
   const a=current.row.getBoundingClientRect(),b=list.getBoundingClientRect()
   if(a.top<b.top||a.bottom>b.bottom)list.scrollTop+=a.top-b.top-Math.max(0,(b.height-a.height)/3)
  }
  function sync(scroll=true){
   if(!playable||!valid())return
   const t=audio.currentTime
   progress.value=t;elapsed.textContent=clock(t);progress.setAttribute('aria-valuetext',clock(t))
   toggle.textContent=audio.paused?'播放':'暫停'
   const now=shown.findLast(x=>Number.isFinite(x.e.t)&&x.e.t<=t)
   if(now!==current){
    current?.row.removeAttribute('aria-current');current=now
    current?.row.setAttribute('aria-current','true')
    if(follow&&scroll)reveal()
   }
  }
  function checkpoint(force=false){
   if(!playable||!touched||src!==audio.src||doc()!==d||active())return
   const t=audio.ended?0:audio.currentTime
   if(!force&&Math.abs(t-saved)<4)return
   saved=t
   Promise.resolve(put(key,t)).catch(()=>{msg.textContent='無法記住回聽位置。'})
  }
  function jump(t){
   if(!valid())return
   touched=true;audio.currentTime=Math.max(0,Math.min(duration,t));sync()
  }
  function play(){
   if(!valid())return
   touched=true
   if(loop){
    msg.replaceChildren(button('停止循環 · '+clock(loop.e.t)+' – '+clock(loop.end),stopLoop))
   }else msg.replaceChildren()
   audio.play().catch(()=>{if(valid())msg.textContent='無法播放，請確認原音已載入。'})
  }
  function tick(){
   if(!valid())return
   if(loop&&audio.currentTime>=loop.end){jump(loop.e.t);if(audio.ended)play()}
   sync();checkpoint()
  }
  function animate(){
   if(!valid()||audio.paused)return
   if(loop&&audio.currentTime>=loop.end)jump(loop.e.t)
   frame=requestAnimationFrame(animate)
  }
  const toggle=button('播放',()=>audio.paused?play():audio.pause(),'rvPlay')
  if(playable){
   audio.ontimeupdate=null
   progress.type='range';progress.min=0;progress.max=duration;progress.step=.01;progress.setAttribute('aria-label','回聽進度')
   progress.oninput=()=>{stopLoop();jump(Number(progress.value))}
   seek.append(elapsed,progress,node('span','',clock(duration)))
   rate.setAttribute('aria-label','播放速度')
   for(const n of [...new Set([.5,.75,1,1.25,1.5,1.75,2,oldRate])].sort((a,b)=>a-b))rate.add(new Option(n+'×',String(n)))
   rate.value=oldRate;rate.onchange=()=>{if(valid())audio.playbackRate=Number(rate.value)}
   const skip=n=>()=>{stopLoop();jump(audio.currentTime+n)}
   controls.append(button('−10 秒',skip(-10)),toggle,button('+10 秒',skip(10)),rate)
   foot.append(seek,controls)
   on(audio,'timeupdate',tick)
   on(audio,'play',()=>{touched=true;sync();cancelAnimationFrame(frame);animate()})
   on(audio,'pause',()=>{sync();checkpoint(true)})
   on(audio,'ended',()=>{if(loop&&valid()){jump(loop.e.t);play()}})
   on(window,'pagehide',()=>checkpoint(true))
   on(document,'visibilitychange',()=>{if(document.hidden)checkpoint(true)})
  }else{track.hidden=true;msg.textContent='這份紀錄沒有可播放的原音。'}
  dialog.onclose=()=>{
   ctrl.abort();cancelAnimationFrame(frame)
   if(playable&&src===audio.src&&doc()===d&&!active()){
    checkpoint(true);audio.pause();audio.playbackRate=oldRate
   }
   dialog.replaceChildren();dialog.onclose=null
  }
  dialog.showModal();render()
  if(!playable)return
  if(!audio.paused||audio.currentTime>.1){touched=true;reveal();animate();return}
  try{
   const t=await get(key)
   const resume=()=>{
    if(valid()&&!ctrl.signal.aborted&&!touched&&Number.isFinite(t)&&t>0&&t<duration){
     jump(t);reveal();msg.textContent='接續上次回聽 · '+clock(t)
    }
   }
   if(audio.readyState)resume()
   else audio.addEventListener('loadedmetadata',resume,{once:true,signal:ctrl.signal})
  }catch{}
 }
}
