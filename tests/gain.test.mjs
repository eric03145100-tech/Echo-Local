import {test} from 'node:test'
import assert from 'node:assert/strict'
import {enhance,measure} from '../web/gain.mjs'
const signal=(n,f)=>Float32Array.from({length:n},(_,i)=>f(i))
const tone=(a,hz=450)=>signal(16000,i=>a*Math.sin(i*2*Math.PI*hz/16000))
test('quiet voice gain preserves raw data, timing and the off path',()=>{
 const x=tone(.005), original=x.slice()
 assert.equal(enhance(x,0),x)
 const normal=enhance(x,12),far=enhance(x,24)
 assert.deepEqual(x,original)
 assert.equal(x.length,normal.length);assert.equal(x.length,far.length)
 const a=measure(normal).rms/measure(x).rms, b=measure(far).rms/measure(x).rms
 assert.ok(a>3.8&&a<4.1)
 assert.ok(b>15&&b<16.1)
})
test('silent, low rumble, constant room noise and clipped input',()=>{
 const silent=new Float32Array(16000)
 assert.deepEqual(enhance(silent,24),silent)
 const x=tone(.001,35)
 assert.ok(measure(enhance(x,24)).rms<measure(x).rms)
 let n=12
 const noise=signal(16000,()=>((n=n*16807%2147483647)/2147483647-.5)*.004)
 assert.ok(measure(enhance(noise,24)).rms<measure(noise).rms)
 const spike=tone(.01)
 spike.fill(-1,10661,10672)
 assert.equal(measure(spike).clipped,true)
 assert.ok(measure(enhance(spike,24)).peak<.941)
})
test('partial frames, gaps and invalid input cannot produce nonfinite samples',()=>{
 for(const length of [0,1,319,320,321,192000,195071]){
  const pcm=signal(length,i=>i%113?-.001:NaN)
  const out=enhance(pcm,12)
  assert.equal(out.length,length)
  assert.ok(out.every(Number.isFinite))
 }
})
