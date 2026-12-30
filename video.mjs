// Files and individual frames stay in this browser. No remote media URLs or subtitle DOM.
const maxBytes=2*1024*1024,maxCues=5000
const tooLarge='字幕檔上限 2 MB，最多 5,000 段。請分段後再匯入。'
const stamp=/^(?:(\d{1,2}):)?([0-5]\d):([0-5]\d)[.,](\d{1,3})$/
function seconds(input){
 const m=stamp.exec(input)
 if(!m||Number(m[1])>=24)return NaN
 return Number(m[1]||0)*3600+Number(m[2])*60+Number(m[3])+Number('0.'+m[4])
}
const entities={amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' ',lrm:'',rlm:''}
function plain(text){
 // Timed text is data only. Preserve math, line breaks, Tai-lo and other scripts.
 return text.replace(/<\/?[a-zA-Z][^<>\n]*>|<\d{2}:[\d:.]+>/gu,'')
  .replace(/&([a-z]+|#\d{1,7}|#x[\da-fA-F]{1,6});/gu,(item,name)=>{
   if(Object.hasOwn(entities,name))return entities[name]
   if(!name.startsWith('#'))return item
   const n=name[1]==='x'?parseInt(name.slice(2),16):Number(name.slice(1))
   return n>0&&n<=0x10ffff&&(n<0xd800||n>0xdfff)?String.fromCodePoint(n):''
  })
  .replace(/[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/gu,' ')
  .split('\n').map(s=>s.trim()).filter(Boolean).join('\n')
}
const cueKey=e=>JSON.stringify([e.t,e.end,e.text])
export function parseSubtitles(raw){
 if(typeof raw!=='string'||raw.length>maxBytes)throw Error(tooLarge)
 const blocks=raw.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim().split(/\n(?:[ \t]*\n)+/u)
 const result=[],seen=new Set()
 for(const block of blocks){
  const lines=block.split('\n')
  if(/^(?:WEBVTT|NOTE|STYLE|REGION)(?:[ \t]|$)/.test(lines[0].trim()))continue
  if(!lines[0].includes('-->'))lines.shift() // optional identifier or SRT index
  const range=/^(\S+)\s*-->\s*(\S+)(?:[ \t].*)?$/u.exec(lines.shift()?.trim()||'')
  if(!range)continue
  const t=seconds(range[1]),end=seconds(range[2])
  if(!(end>t))continue
  const text=plain(lines.join('\n'))
  if(!text)continue
  const row={kind:'逐字稿',t,end,text,img:'',subtitle:true}
  const key=cueKey(row)
  if(seen.has(key))continue
  seen.add(key)
  result.push(row)
  if(result.length>maxCues)throw Error(tooLarge)
 }
 if(!result.length)throw Error('找不到有效的時間碼。請選擇 SRT 或 WebVTT 字幕。')
 return result.sort((a,b)=>a.t-b.t)
}

async function readSubtitle(file){
 if(!/\.(srt|vtt)$/i.test(file.name))throw Error('請選擇 SRT 或 VTT 字幕檔。')
 if(file.size>maxBytes)throw Error(tooLarge)
 const b=new Uint8Array(await file.arrayBuffer())
 const encoding=b[0]===255&&b[1]===254?'utf-16le':b[0]===254&&b[1]===255?'utf-16be':'utf-8'
 try{return new TextDecoder(encoding,{fatal:true}).decode(b)}
 catch{throw Error('字幕編碼無法讀取，請另存為 UTF-8 再匯入。')}
}

export function isVideoFile(file){
 if(!file||/mpegurl|dash\+xml/i.test(file.type)||/\.(?:m3u8?|mpd|pls)$/i.test(file.name))return false
 return /^video\//i.test(file.type)||/\.(mp4|webm|mov|m4v|mkv|avi|3gp|ogv)$/i.test(file.name)
}

export function mountVideo({anchor,doc,blocked,say,capture,page,addCues}){
 const build=(parent,tag,text)=>{
  const element=document.createElement(tag)
  if(text)element.textContent=text
  parent.append(element);return element
 }
 const host=document.createElement('div')
 anchor.after(host)
 const bar=build(host,'div')
 bar.className='row strip'
 const choose=build(bar,'button','匯入字幕')
 choose.type='button';choose.id='importCaptions'
 const fileInput=build(bar,'input')
 fileInput.type='file';fileInput.accept='.srt,.vtt,text/vtt,application/x-subrip'
 fileInput.hidden=true;fileInput.id='captionFile'
 build(bar,'small','SRT、VTT 依時間加入本篇紀錄。')
 const box=build(host,'div')
 box.hidden=true
 const video=build(box,'video')
 video.controls=true;video.playsInline=true;video.preload='metadata';video.id='clipPreview'
 video.style.cssText='display:block;width:100%;max-height:42dvh;background:#102f30;border-radius:10px'
 video.setAttribute('aria-label','本機影片預覽')
 // The recorder makes main inert. Never keep playing behind a recording or a hidden tab.
 const ownerPanel=anchor.closest('section'),main=anchor.closest('main')
 const pauseHidden=()=>{if(document.hidden||ownerPanel?.hidden||main?.inert)video.pause()}
 const observer=new MutationObserver(pauseHidden)
 if(ownerPanel)observer.observe(ownerPanel,{attributes:true,attributeFilter:['hidden']})
 if(main)observer.observe(main,{attributes:true,attributeFilter:['inert']})
 document.addEventListener('visibilitychange',pauseHidden)
 const actions=build(box,'div')
 actions.className='row strip'
 const snap=build(actions,'button','擷取畫面')
 snap.type='button';snap.id='grabFrame';snap.disabled=true
 const close=build(actions,'button','關閉預覽')
 close.type='button'
 const hint=build(box,'small')
 hint.setAttribute('role','status')
 let url='',owner=null,version=0,picking=null
 const busy=()=>{if(!blocked())return false;say('請先結束錄音，並等候處理完成。');return true}
 function clear(){
  ++version;owner=null;if(picking)picking=Symbol('cancelled')
  if(url){
   video.pause();video.removeAttribute('src');video.load()
   URL.revokeObjectURL(url);url=''
  }
  box.hidden=true;snap.disabled=true;choose.disabled=false
  fileInput.value='';hint.textContent=''
 }
 close.onclick=clear
 function show(file){
  clear()
  if(!isVideoFile(file))return false
  owner=doc()
  url=URL.createObjectURL(file)
  hint.textContent='影片只供本次預覽。播放到要保留的位置再擷取，文字辨識依照片設定。'
  box.hidden=false;video.src=url
  return true
 }
 function ready(){
  snap.disabled=!url||video.seeking||!video.videoWidth||video.readyState<2
 }
 for(const event of ['loadeddata','canplay','seeking','seeked','timeupdate'])video.addEventListener(event,ready)
 video.onerror=()=>{
  if(!url||!video.error)return
  snap.disabled=true
  hint.textContent='這個瀏覽器無法預覽此格式。可改用其他影片或單獨匯入字幕。'
 }
 snap.onclick=()=>{
  if(!url||owner!==doc()||busy()||video.seeking||video.readyState<2)return
  video.pause()
  try{
   const t=video.currentTime,img=capture(video,video.videoWidth,video.videoHeight)
   if(!img?.startsWith('data:image/jpeg;base64,'))throw Error()
   const stamp=new Date(t*1000).toISOString().slice(11,19)
   page('影片畫面 '+stamp,img,'',t,'影片畫面',true)
   hint.textContent='已擷取 '+stamp+'，可到「教材」或「紀錄」查看。'
  }catch{hint.textContent='無法擷取，請等畫面載入後重試。'}
 }
 choose.onclick=()=>{
  if(busy())return
  picking=doc()
  fileInput.click()
 }
 async function importCaptions(file){
  const dest=picking||doc(),start=version
  fileInput.value='';picking=null
  if(!file||!dest||dest!==doc()||busy()||choose.disabled)return
  const current=()=>start===version&&dest===doc()
  choose.disabled=true
  try{
   const raw=await readSubtitle(file)
   if(!current()||busy())return
   const existing=new Set(dest.events.filter(e=>e.subtitle).map(cueKey))
   const rows=parseSubtitles(raw).filter(r=>!existing.has(cueKey(r)))
   if(!rows.length)return say('這份字幕已加入。')
   await addCues(rows,file.name)
   if(current())say('已加入 '+rows.length+' 段字幕，請在「紀錄」核對時間與文字。')
  }catch(e){if(current())say(e.message||'無法讀取字幕。')}
  finally{if(current())choose.disabled=false}
 }
 fileInput.onchange=()=>importCaptions(fileInput.files[0])
 return {show,clear,importCaptions}
}
