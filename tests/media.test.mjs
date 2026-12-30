import {test} from 'node:test'
import assert from 'node:assert/strict'
import {kindOf,mountImports,route} from '../web/imports.mjs'
import {isVideoFile} from '../web/video.mjs'
import {lessonAction} from '../web/lesson.js'

// Reference cases are independent of the app's extension tables. A recognized
// container can still require a local decoder for its particular audio codec.
const audio='m4a wav mp3 aiff wma flac ogg opus aac caf ac3 amr w64 m4b aif oga wv ape dts dss dsf au mka weba'.split(' ')
const video='mp4 wmv webm mkv mov avi mpeg ts 3gp m4v mxf ogv 3g2 flv mpg mts m2ts vob'.split(' ')
const file=(name,type='')=>({name,type})
const empty={events:[],parts:0}

for(const [label,extensions,preview] of [['audio',audio,false],['video',video,true]]){
  test('Route '+label+' files even when the system omits or generalizes MIME metadata',()=>{
    for(const ext of extensions){
      for(const f of [file('第 1 堂.'+ext),file('課程.備份.'+ext.toUpperCase(),'application/octet-stream')]){
        assert.equal(kindOf(f),'media',f.name)
        assert.equal(route([f]),'media',f.name)
        assert.equal(isVideoFile(f),preview,f.name)
      }
    }
  })
}

test('Route extensionless audio and video by MIME, keeping the preview exclusive to video',()=>{
  for(const type of ['audio/mp4','audio/webm','video/mp4','video/webm']){
    const f=file('未命名',type)
    assert.equal(route([f]),'media',type)
    assert.equal(isVideoFile(f),type.startsWith('video/'),type)
  }
})

test('Playlist names and MIME types override an otherwise importable container',()=>{
  const playlists=['m3u','M3U8','pls','MPD'].map(ext=>file('課堂.'+ext,'video/mp4'))
  playlists.push(file('課堂.mp3','audio/x-mpegurl'),file('課堂.mov','application/vnd.apple.mpegurl'),
    file('課堂.mp4','application/dash+xml'))
  for(const f of playlists){
    assert.equal(kindOf(f),'',f.name)
    assert.equal(isVideoFile(f),false,f.name)
    assert.throws(()=>route([f]))
  }
})

test('Video without sound offers subtitles, decoded sound takes priority, verified text enables a handout',()=>{
  for(const ext of video){
    const loading='講課.'+ext.toUpperCase()
    assert.equal(lessonAction(empty,{loading,processing:1}).key,'wait',loading)
    assert.equal(lessonAction(empty,{loading}).key,'caption',loading)
    assert.equal(lessonAction({...empty,parts:1},{loading}).key,'transcribe',loading)
    assert.equal(lessonAction({parts:0,events:[{kind:'逐字稿',subtitle:true,text:'第一節'}]},{loading}).key,'generate',loading)
  }
  for(const ext of audio){
    const loading='錄音.'+ext
    assert.notEqual(lessonAction(empty,{loading})?.key,'caption',loading)
    assert.equal(lessonAction({...empty,parts:1},{loading}).key,'transcribe',loading)
  }
})

// Exercise the actual confirmation callbacks without reading or decoding media.
function pick(note){
  const controls={importFiles:{},attach:{},dialog:{open:true,close(){this.open=false}}}
  const $=id=>controls[id]
  const modal=(_,html)=>{
    for(const [,id] of html.matchAll(/id="([^"]+)"/g))controls[id]={isConnected:true,value:''}
  }
  const input=file('訪談.mov'),calls=[]
  const state={note,blocked:false}
  const handlers={media:(f,append=false)=>calls.push({file:f,append})}
  mountImports({$,modal,doc:()=>state.note,active:()=>false,blocked:()=>state.blocked,say:assert.fail,handlers})
  $('importFiles').onclick()
  $('importPicker').files=[input]
  $('importPicker').onchange()
  return {controls,input,calls,state}
}

test('A draft or saved note offers append and new as distinct choices, dispatched once',async()=>{
  for(const note of [{...empty,draft:'草稿'},{events:[{kind:'手記',text:'已儲存'}],parts:0}]){
    for(const append of [true,false]){
      const {controls,input,calls}=pick(note)
      assert.equal(calls.length,0)
      assert.equal(controls.textAsNotes.hidden,false)
      assert.equal(controls.textAsNotes.textContent,'加入本篇')
      assert.equal(controls.fileApply.textContent,'另建筆記')
      const action=append?controls.textAsNotes:controls.fileApply
      await Promise.all([action.onclick(),action.onclick()])
      assert.deepEqual(calls,[{file:input,append}])
      assert.equal(controls.dialog.open,false)
    }
  }
})

test('A document with an existing recording only offers to create a separate note',async()=>{
  const {controls,calls,input}=pick({...empty,parts:1})
  assert.equal(calls.length,0)
  assert.equal(controls.textAsNotes.hidden,true)
  await controls.fileApply.onclick()
  assert.deepEqual(calls,[{file:input,append:false}])
})

test('Cancel, changing the active note or becoming busy invalidates media confirmation',async()=>{
  for(const change of ['cancel','switch','busy']){
    const {controls,calls,state}=pick({...empty,draft:'保留這段'})
    if(change==='cancel')controls.dialog.close()
    if(change==='switch')state.note={...empty}
    if(change==='busy')state.blocked=true
    await controls.textAsNotes.onclick()
    await controls.fileApply.onclick()
    assert.deepEqual(calls,[],change)
  }
})
