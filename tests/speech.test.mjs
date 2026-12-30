import test from 'node:test'
import assert from 'node:assert/strict'
import {segment} from '../web/speech.js'
import {decoder,validDelta,improved,sampleOK,language,step,measure,format} from '../web/whisper-fit.js'
import {readFile} from 'node:fs/promises'

const e={kind:'錄音初稿',original:'原始',text:'正確',t:0.25,end:1}
const d={id:'d',parts:3,lang:'zh'}
const get=async k=>new Int16Array([7777,3300,5000][+k[2]]).fill((1+Number(k[2]))*4096)
test('Extract exactly the reviewed audio across unequal chunks',async()=>{
 const x=await segment(get,d,e)
 assert.equal(x.pcm.length,12000)
 assert.deepEqual([0,3776,3777,7076,7077,11999].map(i=>x.pcm[i]),[.125,.125,.25,.25,.375,.375])
 assert.equal(x.hash,(await segment(get,d,{...e,text:'另一種寫法'})).hash)
})
test('Exclude unreviewed, synthetic note, missing, silent and unsupported inputs',async()=>{
 for(const change of [{original:'正確'},{original:null},{kind:'手記'},{t:1},{end:45},{unknown:true},{text:'<|startoftranscript|>'}])
  assert.equal(await segment(get,d,{...e,...change}),undefined)
 assert.equal(await segment(get,{...d,parts:2},e),undefined)
 assert.equal(await segment(get,{...d,lang:'yue'},e),undefined)
 assert.equal(sampleOK(new Float32Array(16000),'hello'),false)
 assert.deepEqual(['中文','hello','한국어','ありがとう'].map(s=>language('',s)),['zh','en','ko','ja'])
})
test('Only a lower held-out loss without extra errors may be used',()=>{
 const a={loss:.5,miss:2,n:8}
 assert.ok(improved(a,{...a,loss:.4}))
 for(const r of [{},{loss:.6},{n:7,loss:.2},{loss:0,miss:3},{loss:NaN}])assert.ok(!improved(a,{...a,...r}))
})
test('Gradients move both affine parameters and stay finite within limits',()=>{
 const n=51865,h=384,g=new Float64Array(2*h)
 const out=new Float32Array(n*4),input=new Float32Array(h*4).fill(2)
 const projection=new Uint8Array(n*h).fill(format.zero)
 projection[3*h]++
 const score=measure(out,[3],input,projection,g)
 assert.ok(Math.abs(score.loss-Math.log(n))<1e-7)
 assert.ok(g[h]<0);assert.equal(g[0],2*g[h])
 const delta=step(null,g)
 assert.ok(delta[0]>0&&delta[h]>0&&validDelta(delta))
 assert.throws(()=>step(null,new Float64Array(768)))
 delta[0]=NaN;assert.ok(!validDelta(delta))
})
test('Guard model identity and update only the expected ONNX scale and bias',async()=>{
 const parts=await Promise.all(['00','01'].map(n=>readFile(new URL('../web/whisper/onnx/decoder'+n,import.meta.url))))
 const raw=Buffer.concat(parts),delta=new Float32Array(768)
 delta[0]=.25;delta[384]=-.125
 const patched=await decoder(Uint8Array.from(raw).buffer,delta,false)
 const b=new DataView(patched.body)
 for(const [i,j] of [[0,0],[1,384]]){
  const pos=format.positions[i]
  assert.equal(b.getFloat32(pos,true),Math.fround(raw.readFloatLE(pos)+delta[j]))
 }
 raw[0]^=1
 await assert.rejects(decoder(Uint8Array.from(raw).buffer,delta,true),/版本不符/)
})
import {safeTranscript,repeated,charErrors} from '../web/whisper-fit.js'
test('Reject loops and high character errors even with a lower loss',()=>{
 assert.ok(repeated('請'.repeat(220)))
 assert.ok(repeated('好的，'.repeat(110)))
 assert.ok(!safeTranscript('星期五上課要帶作業和筆記。','C3255','請'.repeat(220)))
 assert.ok(!safeTranscript('請把作業交給老師。','請把字幕提醒','請把字幕提醒啦'))
 assert.ok(!safeTranscript('這次作業請在星期五以前交。','此次的節目','此次的節目'))
 assert.ok(!safeTranscript('星期五才交作業','星期五才交作業','星期天才交作業'))
 assert.ok(!safeTranscript('星期五才交作業','',''))
 assert.ok(safeTranscript('星期五才交作業','星期三才交作業','星期五才交作業！'))
 assert.ok(safeTranscript('Friday','friday','FRIDAY.'))
 assert.deepEqual(charErrors('新學期，開始','新學季開始'),{errors:1,length:5})
})
