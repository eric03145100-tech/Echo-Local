import {mediaType,mediaAccept} from './media-formats.mjs'
import {pasted} from './notes-core.mjs'

const materials='image/*,.pdf,.pptx,.docx,.txt'
const all=materials+','+mediaAccept+',.srt,.vtt,.zip,.esync'
export function kindOf({name,type=''}) {
  if(/\.txt$/i.test(name))return 'text'
  if(/\.(srt|vtt)$/i.test(name)||type==='text/vtt')return 'subtitle'
  if(/\.zip$/i.test(name))return 'backup'
  if(/\.esync$/i.test(name))return 'sync'
  if(/\.(pdf|pptx|docx|jpe?g|png|webp|gif|bmp|heic|avif)$/i.test(name)||type.startsWith('image/'))return 'material'
  return mediaType({name,type})?'media':''
}
export function route(files,recording=false){
  const kinds=files.map(kindOf)
  if(!files.length||kinds.includes(''))throw Error('無法辨識檔案類型，請重新選擇。')
  if(kinds.every(k=>k==='material'||k==='text')){
    return !recording&&files.length===1&&kinds[0]==='text'?'text':'material'
  }
  if(recording)throw Error('錄音中只能加入教材或圖片。')
  if(files.length>1)throw Error('教材和圖片可一次多選。影音、字幕和備份請逐一匯入。')
  return kinds[0]
}
export async function readText(file){
  if(file.size>2097152)throw Error('手記限 2 MB 以內的 UTF-8 文字檔。')
  let text
  try{text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())}
  catch{throw Error('請另存為 UTF-8 文字檔。')}
  const rows=pasted(text)
  if(!rows.length||rows.length>5000||rows.some(x=>x.text.length>120000||x.t>=31536000))throw Error('請檢查文字內容及時間碼，最多 5,000 筆。')
  return rows
}
export function mountImports({$,modal,doc,active,blocked,say,handlers}){
  function open(){
    const target=doc(),recording=active()
    modal('匯入檔案',`<div id="importPanel">
      <button id="dropFiles" type="button"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 16V3m-5 5 5-5 5 5M4 14v6h16v-6"/></svg>
        <strong>選擇檔案</strong><small>或拖曳到這裡</small></button>
      <input hidden type="file" id="importPicker" multiple accept="${recording?materials:all}">
      <div id="formats">${recording?'錄音中可加入教材和圖片。':'<div>音檔與影片 <small>M4A、WAV、MP3、MP4 等</small></div><div>字幕 <small>SRT、VTT</small></div>'}
        <div>教材與圖片 <small>PDF、PPTX、DOCX、TXT，可多選</small></div>
        ${recording?'':'<div>手記與備份 <small>TXT、ZIP、ESYNC</small></div>'}</div>
      <div id="fileChoice" hidden><strong id="fileName"></strong><p id="importHint"></p>
        <div id="txtOptions" hidden><label>原錄音日期<input id="importDay" type="date" min="1970-01-01"></label></div>
        <div class="row"><button id="fileApply" class="primary"></button><button id="textAsNotes">另存手記</button></div>
      </div><div id="readingFile" hidden><strong id="readingName"></strong>
        <p id="importProgress" role="status"></p><button id="cancelRead" type="button">取消匯入</button></div><div id="importError" role="alert"></div></div>`)
    const pick=$('importPicker'),zone=$('dropFiles'),error=$('importError'),panel=$('importPanel')
    const choice=$('fileChoice'),asNotes=$('textAsNotes'),apply=$('fileApply'),date=$('importDay')
    const current=()=>panel.isConnected&&$('dialog').open&&doc()===target&&active()===recording
    const close=()=>{if(panel.isConnected&&$('dialog').open)$('dialog').close()}
    const progress=$('importProgress')
    let working=false
    async function run(kind,files){
      if(working||!current())return
      if(kind!=='material'&&blocked()){error.textContent='請等候目前的處理完成。';return}
      working=true;error.textContent=''
      zone.disabled=apply.disabled=asNotes.disabled=true
      try{
        const file=files[0]
        if(kind==='notes'){
          const created=Date.parse(date.value+'T12:00:00+08:00')
          if(!date.value||!Number.isFinite(created)||created<0)throw Error('請先填寫原錄音日期。')
          const rows=await readText(file)
          if(!current()||blocked())return
          await handlers.notes(file,rows,created)
        }else if(kind==='material') await handlers.material(files)
        else if(kind==='media'||kind==='append'){
          const controller=new AbortController(),cancel=()=>controller.abort()
          const dialog=$('dialog')
          dialog.addEventListener?.('close',cancel)
          const reading=$('readingFile'),stop=$('cancelRead')
          const wasChoosing=!choice.hidden
          $('readingName').textContent=file.name
          choice.hidden=zone.hidden=$('formats').hidden=true
          reading.hidden=stop.hidden=false
          stop.onclick=()=>{cancel();close()}
          progress.textContent='正在讀取音軌…'
          try{
            await handlers.media(file,kind==='append',controller.signal,(msg,saved)=>{
              progress.textContent=msg
              if(saved)stop.hidden=true
            })
          }finally{
            dialog.removeEventListener?.('close',cancel)
            reading.hidden=true
            zone.hidden=false
            choice.hidden=!wasChoosing
            $('formats').hidden=wasChoosing
            progress.textContent=''
          }
        }else await handlers[kind](file)
        close()
      }catch(e){
        if(e.name==='AbortError')return
        const msg=e.message||'匯入失敗，請檢查檔案。'
        if(current())error.textContent=msg
        else say(msg)
      }finally{working=false;zone.disabled=apply.disabled=asNotes.disabled=false}
    }
    function selected(files){
      if(!files.length||working||!current())return
      choice.hidden=true;$('formats').hidden=false;error.textContent=''
      try{
        const kind=route(files,recording),file=files[0]
        const separate=kind==='media'&&(target.parts||target.events.length||target.draft)
        if(kind!=='text'&&kind!=='backup'&&!separate)return run(kind,files)
        $('formats').hidden=true;choice.hidden=false;$('fileName').textContent=file.name
        $('txtOptions').hidden=kind!=='text'
        const append=kind==='media'&&!target.parts
        asNotes.hidden=kind!=='text'&&!append
        asNotes.textContent=append?'加入本篇':'另存手記'
        $('importHint').textContent=kind==='text'?'加入本篇教材，或填寫日期後另存為一篇手記。':kind==='backup'?'還原為新副本，保留原有筆記。':append?'將影音加入本篇，或另建一篇筆記。':'目前的筆記會先儲存，再為影音建立新筆記。'
        apply.textContent=kind==='text'?'加入教材':kind==='backup'?'還原副本':'另建筆記'
        apply.onclick=()=>run(kind==='text'?'material':kind,files)
        asNotes.onclick=()=>run(append?'append':'notes',files)
      }catch(e){error.textContent=e.message}
    }
    zone.onclick=()=>pick.click()
    pick.onchange=()=>{const files=[...pick.files];pick.value='';selected(files)}
    panel.ondragover=e=>{e.preventDefault();zone.classList.add('dragging')}
    panel.ondragleave=()=>zone.classList.remove('dragging')
    panel.ondrop=e=>{e.preventDefault();zone.classList.remove('dragging');selected([...e.dataTransfer.files])}
  }
  $('importFiles').onclick=open
  $('attach').onclick=open
}
