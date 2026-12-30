import {test} from 'node:test'
import assert from 'node:assert/strict'
import {lessonAction} from '../web/lesson.js'
const doc={parts:0,events:[]}
const audio={...doc,parts:1}
const ready={...audio,events:[{kind:'字幕',text:'先放入種子，再澆水。'}]}
test('hide the next step for an empty or recording session',()=>{
 assert.equal(lessonAction(doc),null)
 assert.equal(lessonAction(ready,{active:true}),null)
})
test('offer captions or transcription when there is no usable text',()=>{
 assert.equal(lessonAction(doc,{loading:'Class.MP4'}).key,'caption')
 assert.equal(lessonAction(audio).key,'transcribe')
 assert.equal(lessonAction({...doc,events:[{img:'photo',ocr:true,text:'草稿'}]}).key,'verify')
 assert.equal(lessonAction({...audio,events:[{text:'不清楚',unknown:true}]}).key,'transcribe')
})
test('show progress, generation and review at the right time',()=>{
 for(const op of [{building:true},{processing:1},{pending:1}])assert.equal(lessonAction(ready,op).key,'wait')
 assert.equal(lessonAction(ready).key,'generate')
 assert.equal(lessonAction(ready,{made:true}).key,'show')
})
