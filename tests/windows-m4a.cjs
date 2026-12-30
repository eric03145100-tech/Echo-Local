// Recreate either synthetic 2s fixture with ffmpeg (codec = aac or alac):
// ffmpeg -f lavfi -i sine=frequency=620:sample_rate=44100:duration=2 -bitexact -c:a "$codec" -map_metadata -1 "tone-$codec.m4a"
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const path=require('node:path')
const windows=process.platform==='win32'
const pages='https://eric03145100-tech.github.io/Echo-Local/'
const desktop='http://127.0.0.1:48931/'

async function test(browser,root){
 const context=await browser.newContext({locale:'zh-TW',serviceWorkers:'block'})
 try{
  const page=await context.newPage(),errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.addInitScript(()=>localStorage.setItem('echo.external.v1','off'))
  await page.goto(root)
  await page.waitForFunction(()=>!!document.getElementById('importFiles')?.onclick)
  console.log(root,await page.title())
  await page.click('#tabs button:nth-child(3)')
  await page.uncheck('#asr')
  await page.click('#tabs button:nth-child(5)')
  await page.uncheck('#auto')
  for(const codec of ['aac','alac']){
   await page.click('#importFiles')
   const [selection]=await Promise.all([page.waitForEvent('filechooser'),page.click('#dropFiles')])
   await selection.setFiles(path.join(__dirname,'fixtures','tone-'+codec+'.m4a'))
   if(await page.isVisible('#fileApply'))await page.click('#fileApply')
   await page.waitForFunction(()=>!document.querySelector('#dialog').open||document.querySelector('#importError')?.textContent)
   if(await page.isVisible('#dialog'))throw Error(await page.innerText('#dialog'))
   await page.waitForFunction(()=>Number.isFinite(document.getElementById('play').duration))
   const playback=await page.locator('#play').evaluate(async audio=>{
    const pcm=new Int16Array(await (await fetch(audio.src)).arrayBuffer(),44)
    await audio.play()
    await new Promise(resolve=>setTimeout(resolve,650))
    audio.pause()
    return {peak:pcm.reduce((m,s)=>Math.max(m,Math.abs(s)),0),samples:pcm.length,time:audio.currentTime,duration:audio.duration}
   })
   console.log(codec,playback)
   assert.ok(Math.abs(playback.duration-2)<0.1&&Math.abs(playback.samples-32000)<1600)
   assert.ok(playback.peak>500&&playback.time>0.05)
  }
  assert.deepEqual(errors,[])
 }finally{await context.close()}
}

;(async()=>{
 for(const channel of windows?['msedge','chrome']:['chromium']){
  const browser=await chromium.launch(windows?{channel}:{executablePath:'/usr/bin/chromium'})
  console.log(process.platform,channel,browser.version())
  try{
   await test(browser,desktop)
   if(windows)await test(browser,pages)
  }finally{await browser.close()}
 }
})().catch(error=>{console.error(error);process.exitCode=1})
