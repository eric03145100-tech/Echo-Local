import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parseSubtitles,isVideoFile} from '../web/video.mjs'

test('SRT preserves mixed script, timestamps, newline and combining marks',()=>{
 const text='明天 finish 實驗。\n台語 Tâi-gí ho̍h'
 assert.deepEqual(parseSubtitles('\uFEFF1\r\n00:01:02,050 --> 00:01:04,560\r\n'+text),[
  {kind:'逐字稿',t:62.05,end:64.56,text,img:'',subtitle:true}
 ])
})
test('WebVTT preserves spoken words and ignores styles, comments and positioning',()=>{
 const text='WEBVTT - Demo\n\nSTYLE\n::cue { color:red }\n\nNOTE test\n00:00.000 --> 00:00.500\nignored\n\nintro\n00:01.4 --> 00:02.80 align:start position:20%\n<v Teacher><b>Hello!</b> &amp; <00:01.650>你好。'
 assert.deepEqual(parseSubtitles(text).map(({t,end,text})=>[t,end,text]),[[1.4,2.8,'Hello! & 你好。']])
})
test('No markup execution, decoded entities and ordinary math preserved as text',()=>{
 const txt=parseSubtitles('00:01.000 --> 00:02.800\n<img src=x onerror=alert(1)><i>42</i> &amp; 2 < 3 &gt; 1 &#x53F0; &#35486;')[0].text
 assert.equal(txt,'42 & 2 < 3 > 1 台 語')
})
test('Stable chronological sorting, distinct overlap and no duplicate rows',()=>{
 const s='00:04.000 --> 00:05.000\n較晚'
 const rows=parseSubtitles([s,'00:03.000 --> 00:05.000\n較早',s,'00:04.000 --> 00:05.000\n同時'].join('\n\n'))
 assert.deepEqual(rows.map(r=>r.text),['較早','較晚','同時'])
})
test('Reject invalid or missing intervals and non-subtitle content',()=>{
 for(const source of ['', 'title only','00:20.000 --> 00:10.000\nbackward','00:01.1 --> 00:01.1\nzero','00:60.000 --> 01:14.000\ninvalid','24:01:00.000 --> 24:01:01.000\nlong','00:01.000 --> 00:02.000\n<i></i>'])
  assert.throws(()=>parseSubtitles(source),/時間碼/)
 assert.throws(()=>parseSubtitles('x'.repeat(2*1024*1024+1)),/2 MB/)
 assert.throws(()=>parseSubtitles(Array.from({length:5001},(_,i)=>'00:01.000 --> 00:02.000\n'+i).join('\n\n')),/5,000/)
})
test('Identify local videos when the browser leaves MIME blank, exclude playlists',()=>{
 for(const name of ['課堂.MOV','片段.mP4','會議.webm','記錄.mkv'])assert.ok(isVideoFile({name,type:''}))
 assert.ok(isVideoFile({name:'demo',type:'video/mp4'}))
 for(const file of [null,{name:'檔.m3u8',type:'video/mp4'},{name:'檔.mp3',type:'audio/mpeg'}])assert.ok(!isVideoFile(file))
})
