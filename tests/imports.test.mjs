import {test} from 'node:test'
import assert from 'node:assert/strict'
import {kindOf,route,readText,mountImports} from '../web/imports.mjs'

const file=(name,type='')=>({name,type})

test('Route local files with absent or generic MIME types',()=>{
  for(const [kind,files] of Object.entries({
    media:[file('錄音.M4A'),file('課程.mov'),file('音訊','audio/mpeg'),file('影片','video/mp4')],
    subtitle:[file('字幕.SRT','text/plain'),file('字幕.vtt')],
    material:[file('課程.PDF'),file('簡報.pptx','application/zip'),file('講義.docx'),file('圖.PNG'),file('圖','image/jpeg')],
    sync:[file('Echo.ESYNC','application/octet-stream')],
    backup:[file('Echo.ZIP','application/zip')]
  }))for(const f of files)assert.equal(route([f]),kind,f.name)
})

test('A single TXT offers a choice, but batches and live recording only attach materials',()=>{
  const txt=file('筆記.TxT','text/plain')
  assert.equal(route([txt]),'text')
  assert.equal(route([txt],true),'material')
  for(const recording of [true,false]){
    assert.equal(route([txt,file('其他.txt')],recording),'material')
    assert.equal(route([file('附件.jpg'),txt,file('講義.pdf')],recording),'material')
  }
  for(const ext of ['mp4','wav','srt','zip','esync'])
    assert.throws(()=>route([file('檔案.'+ext)],true),/錄音中/)
})

test('Reject unsupported files, playlists and mixed imports before processing any item',()=>{
  assert.throws(()=>route([]))
  for(const f of [file('未支援.exe'),file('list.m3u8','video/mp4'),file('a.mp3','audio/x-mpegurl'),file('stream.mpd')]){
    assert.equal(kindOf(f),'')
    assert.throws(()=>route([file('圖.png'),f]))
  }
  for(const names of [['a.mp3','b.wav'],['a.srt','a.mp4'],['a.pdf','a.zip'],['a.esync','a.txt']])
    assert.throws(()=>route(names.map(name=>file(name))),/逐一/)
})

test('Read UTF-8 notes with a BOM, CRLF, mixed scripts and optional timestamps',async()=>{
  const rows=await readText(new Blob(['\uFEFF[01:02:03] 重點 Tâi-gí ho̍h\r\n\r\n[2.5s] 例題\n補充\n補充']))
  assert.deepEqual(rows.map(x=>[x.kind,x.t,x.text]),[
    ['手記',3723,'重點 Tâi-gí ho̍h'],['手記',2.5,'例題'],['手記',null,'補充'],['手記',null,'補充']
  ])
  assert.notEqual(rows[2].id,rows[3].id)
})

test('Reject invalid UTF-8, empty notes and out-of-range input',async()=>{
  await assert.rejects(readText(new Blob([Uint8Array.of(0xc3,0x28)])),/UTF-8/)
  await assert.rejects(readText({size:2*1024*1024+1}),/2 MB/)
  for(const input of [' \n[1s]  ','[31536000s] 過長','字'.repeat(120001),'筆記\n'.repeat(5001)])
    await assert.rejects(readText(new Blob([input])),/文字內容|時間碼/)
  assert.equal((await readText(new Blob(['筆記\n'.repeat(5000)]))).length,5000)
})

// Exercise the dialog callbacks without a browser or filesystem picker.
function choose(input,handlers){
  const controls={importFiles:{},attach:{},dialog:{open:true,close(){this.open=false}}}
  const $=id=>controls[id]
  const note={events:[],draft:'未完成'}
  const modal=(_,html)=>{
    for(const [,id] of html.matchAll(/id="([^"]+)"/g))controls[id]={isConnected:true,value:''}
  }
  mountImports({$,modal,doc:()=>note,active:()=>false,blocked:()=>false,say:assert.fail,handlers})
  $('importFiles').onclick()
  $('importPicker').files=[input]
  $('importPicker').onchange()
  return controls
}

test('TXT can be attached unchanged or saved as dated notes after confirmation',async()=>{
  const txt=Object.assign(new Blob(['[03:00] 測試']),{name:'課堂.txt'})
  const calls=[]
  const handlers={material:files=>calls.push(files),notes:(...args)=>calls.push(args)}
  const first=choose(txt,handlers)
  assert.equal(calls.length,0)
  await first.fileApply.onclick()
  assert.deepEqual(calls,[[txt]])
  const next=choose(txt,handlers)
  await next.textAsNotes.onclick()
  assert.equal(calls.length,1)
  assert.match(next.importError.textContent,/日期/)
  next.importDay.value='2026-12-30'
  await next.textAsNotes.onclick()
  assert.deepEqual(calls[1],[txt,await readText(txt),Date.UTC(2026,11,30,4)])
})

test('Backups and media with an existing draft require confirmation and respect cancellation',async()=>{
  for(const [kind,f] of [['backup',file('Echo.zip')],['media',file('原音.wav')]]){
    const calls=[],handlers={[kind]:input=>calls.push(input)}
    const first=choose(f,handlers)
    first.dialog.close()
    await first.fileApply.onclick()
    const next=choose(f,handlers)
    assert.equal(calls.length,0)
    await next.fileApply.onclick()
    assert.deepEqual(calls,[f])
  }
})
