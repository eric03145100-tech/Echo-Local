import {networkOn,serviceFetch,offlineMessage} from './network.js'
import {seal,unseal,davClient} from './sync-transport.mjs'
import {pasted} from './notes-core.mjs'
import {planSync,completeSync,describeValue} from './sync-model.mjs'

// The loop is scoped to the selected lesson, this window and explicit consent.
// Its WebDAV credentials and encryption passphrase never enter storage.
export function syncController({$,modal,current,ready,get,commit,db,readNotes}){
  let auto=null,controller=null,timer=null,working=false
  const state=s=>$('syncState').textContent=s
  function stop(message=''){
    clearInterval(timer);timer=null;auto=null
    controller?.abort();controller=null
    state(message)
  }
  function netChanged(){
    if(networkOn())return
    stop('聯網已關閉，自動同步已停止。')
    for(const k of ['syncUser','syncPassword','syncPass'])if($(k))$(k).value=''
    if($('syncReview'))$('syncReview').replaceChildren()
  }
  function bind(){
    window.addEventListener('echo-network',netChanged)
    window.addEventListener('pagehide',()=>{stop();if($('syncPass'))$('dialog').close()})
    window.addEventListener('online',()=>{if(auto)tick()})
    document.addEventListener('visibilitychange',()=>{if(auto&&!document.hidden)tick()})
  }
  async function transaction(config,manual){
    const doc=current(),rev=doc.rev,link=await get('echo-link:'+doc.id)
    const control=new AbortController()
    controller=control
    const {signal}=control
    const check=()=>{
      if(signal.aborted||doc!==current()||doc.rev!==rev||!ready()||
         (!manual&&($('dialog').open||document.hidden))||
         (manual&&(!$('dialog').open||!$('syncPass'))))throw Error('狀態已變更，請重新比對。')
    }
    check()
    const {method,pass}=config
    if([...pass].length<12||!pass.trim())throw Error('請填寫至少 12 個字元的同步密語。')
    let remote=null,client=null,etag=null
    if(method==='dav'){
      if(!networkOn())throw Error(offlineMessage)
      client=davClient({...config,signal},serviceFetch)
      if(manual&&!confirm('連線到 '+client.url+' 讀取加密檔？按下確認套用後才會寫入。'))throw Error('已取消連線。')
      const r=await client.get()
      check()
      if(r){etag=r.etag;remote=await unseal(r.text,pass)}
      else if(!manual)throw Error('遠端檔案已移除，請重新確認後再建立。')
    }else if(method==='import'){
      const f=config.file
      if(!f||!f.size||f.size>11200000)throw Error('請選擇有效的 .esync 檔案。')
      remote=await unseal(await f.text(),pass)
    }
    check()
    const plan=planSync(doc,link,remote)
    if(plan.first&&await get('echo-pair:'+plan.book.docId))throw Error('這篇已在本機配對，請從檔案庫開啟原筆記。若在垃圾桶，請先還原。')
    const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
    const other=new Map(remote?.book.items.map(x=>[x.id,x]))
    const outgoingDeletes=plan.book.items.filter(x=>x.clock.some(d=>d.value===null)&&
      other.get(x.id)?.clock.some(d=>d.value!=null)&&!same(x,other.get(x.id))).length
    if(!manual&&(plan.conflicts.length||plan.remove||outgoingDeletes))throw Error('有刪除或版本衝突，請開啟同步面板核對。')
    async function finish(choices){
      check()
      const result=completeSync(doc,plan,choices)
      const upload=client&&!same(remote,result.packet)
      const payload=upload||method==='export'?await seal(result.packet,pass):null
      check()
      if(!link||!same(link.book,result.packet.book)){
        await commit(db,doc,rev,result,check)
      }
      if(upload){
        if(signal.aborted||!networkOn())throw Error('已保留本機版本，連線中斷，請再同步。')
        try{await client.put(payload,etag)}
        catch(e){throw Error('已保留本機版本，遠端尚未確認。'+e.message)}
      }
      if(method==='export'){
        if(signal.aborted)return
        const a=document.createElement('a'),url=URL.createObjectURL(new Blob([payload],{type:'application/octet-stream'}))
        a.href=url;a.download='Echo-'+result.packet.book.docId.slice(0,8)+'.esync'
        document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)
      }
    }
    return {plan,remote,client,finish,outgoingDeletes}
  }
  async function tick(){
    if(!auto||working||!networkOn()||!navigator.onLine||document.hidden||$('dialog').open||!ready())return
    if(auto.id!==current().id)return stop()
    working=true
    const token=auto
    try{
      const t=await transaction(token,false)
      if(token!==auto)return
      await t.finish(new Map())
      if(token===auto)state('已同步 '+new Date().toLocaleTimeString('zh-TW')+' · 每 30 秒檢查')
    }catch(e){
      if(token===auto)stop('已暫停同步。'+e.message)
    }finally{working=false}
  }
  function open(){
    if(!ready()||working)return state('請先等候錄音、辨識、存檔或同步結束。')
    const last=auto
    stop()
    const id=current().id
    const html='<div id="echoSync"><p id="syncAbout"></p><p class="muted">只交換本篇標題、手記、逐字稿、待辦、星號與本篇模板。原音、附件、聲紋、AI 草稿、郵件和日曆核准留在原裝置。第二台請用空白筆記接收。</p>'+
      '<label>同步密語<input type="password" autocomplete="new-password" id="syncPass" placeholder="兩台相同，至少 12 個字元"></label><p class="muted">請另行保管密語，遺失無法復原。同步檔有加密，一般 ZIP 備份沒有加密。</p>'+
      '<details><summary>從 iPhone 或 iPad 匯入 TXT 手記</summary><p>請在原生版先匯出筆記，再於空白筆記開啟文字檔。日期請填寫實際錄音日。</p><input type="date" id="syncDate" aria-label="實際錄音日期"><input type="file" id="syncTxt" accept=".txt,text/plain" aria-label="匯入手記文字檔"></details>'+
      '<h3>加密檔案</h3><div class="row"><button id="syncExport">匯出 .esync</button><button id="syncImport">讀取並比對</button><input type="file" id="syncPick" hidden></div>'+
      '<p class="muted">將檔案交給另一台裝置，比對並套用。若有修改，匯出新版再傳回原裝置。</p>'+
      '<h3>WebDAV 雙向同步</h3><p class="muted">使用已有的私人 HTTPS 資料夾。須支援跨來源讀寫及強 ETag。每篇用不同代號。</p>'+
      '<label>資料夾網址<input type="url" autocomplete="off" id="syncFolder" placeholder="https://example.org/dav/echo/"></label>'+
      '<label>工作區代號<input id="syncName" maxlength="48" placeholder="例如 stage-01" autocomplete="off"></label>'+
      '<div class="row"><label>WebDAV 帳號<input autocomplete="off" id="syncUser"></label><label>WebDAV 密碼<input autocomplete="new-password" type="password" id="syncPassword"></label></div>'+
      '<label class="auto"><input type="checkbox" id="syncAuto">套用後，每 30 秒在前景同步本篇</label>'+
      '<p class="muted">勾選後帳密和密語暫留本頁記憶體。切換筆記、重開面板、關閉聯網或離開頁面即停止。離線期間先在本機編輯。</p>'+
      '<button id="syncDav" class="primary">比對 WebDAV</button><p id="syncMsg" role="status"></p><div id="syncReview"></div></div>'
    modal('雙向同步',html)
    const root=$('echoSync'),review=$('syncReview'),msg=$('syncMsg')
    const show=s=>{msg.textContent=s}
    $('syncAbout').textContent='目前開啟　'+(current().title||'未命名筆記')
    if(last){
      $('syncFolder').value=last.folder;$('syncName').value=last.name
      show('本篇自動同步已停止。若要重啟，請重新輸入密語並比對。')
    }
    const controls=[...root.querySelectorAll('input,button')]
    const lock=b=>{for(const c of controls)c.disabled=b}
    const reset=()=>{controller?.abort();review.replaceChildren();show('')}
    for(const c of controls)if(c.tagName==='INPUT'&&c.type!=='file')c.oninput=reset
    async function run(method,file){
      if(working)return
      reset();working=true;lock(true)
      const config={method,id,pass:$('syncPass').value,file,folder:$('syncFolder').value,name:$('syncName').value.trim(),user:$('syncUser').value,password:$('syncPassword').value}
      const repeat=method==='dav'&&$('syncAuto').checked
      const finish=async(t,choices)=>{
        working=true;lock(true)
        review.replaceChildren()
        show('正在套用…')
        try{
          await t.finish(choices)
          if(!root.isConnected||!$('dialog').open||current().id!==id)return
          for(const key of ['syncPass','syncPassword','syncUser'])$(key).value=''
          if(repeat&&networkOn()){
            auto=config;timer=setInterval(tick,30000)
            state('前景同步中 · 每 30 秒檢查 · 重開同步面板可停止')
          }else state('已完成本篇文字比對')
          show(method==='export'?'已產生加密檔，請確認下載完成。':method==='import'?'已合併到本機。請匯出加密檔傳回另一台。':'同步完成。'+(repeat?'關閉此面板後開始定期檢查。':''))
          if(repeat){
            const off=document.createElement('button')
            off.textContent='停止自動同步'
            off.onclick=()=>{stop();review.replaceChildren();show('已停止同步。')}
            review.append(off)
          }
        }catch(e){show(e.message)}
        finally{working=false;lock(false)}
      }
      try{
        if(auto)stop()
        show('正在讀取與比對…')
        const t=await transaction(config,true)
        if(method==='export'){await finish(t,new Map());return}
        const p=t.plan,choices=new Map()
        show((p.first?'接收一篇新筆記。':!t.remote?'找不到遠端檔案，將建立新檔。':'')+
          '本機將新增 '+p.add+' 筆、更新 '+p.edit+' 筆、刪除 '+p.remove+' 筆，標題或模板變動 '+p.metadata+' 項，衝突 '+p.conflicts.length+' 筆。'+(t.client&&t.outgoingDeletes?'遠端有 '+t.outgoingDeletes+' 筆涉及刪除，請特別核對。':''))
        const submit=document.createElement('button')
        submit.id='syncApply';submit.className='primary'
        submit.textContent=method==='dav'?'確認合併並同步至 WebDAV':'確認合併至本機'
        submit.disabled=!!p.conflicts.length
        for(const [n,c] of p.conflicts.entries()){
          const box=document.createElement('fieldset'),legend=document.createElement('legend')
          legend.textContent='衝突 '+(n+1)+'　選擇要保留的版本'
          box.append(legend)
          for(const v of c.values){
            const label=document.createElement('label'),radio=document.createElement('input')
            label.className='auto';radio.type='radio';radio.name='version-'+n
            radio.onchange=()=>{choices.set(c.id,v);submit.disabled=choices.size!==p.conflicts.length}
            label.append(radio,document.createTextNode(describeValue(c.id,v)));box.append(label)
          }
          review.append(box)
        }
        submit.onclick=()=>finish(t,choices)
        review.append(submit)
        msg.scrollIntoView({block:'nearest'})
      }catch(e){show(e.message)}
      finally{working=false;lock(false)}
    }
    $('syncTxt').onchange=async e=>{
      const f=e.target.files[0],day=$('syncDate').value,doc=current()
      e.target.value=''
      if(!f||working)return
      reset();working=true;lock(true)
      try{
        if(doc.events.length||doc.parts||doc.title||doc.draft||doc.syncMark)throw Error('請從一篇新的空白筆記匯入 TXT。')
        const created=Date.parse(day+'T12:00:00+08:00')
        if(!day||!Number.isFinite(created)||created<0)throw Error('請先填實際錄音日期，再選擇文字檔。')
        if(!/\.txt$/i.test(f.name)||f.size>2097152)throw Error('請選擇 2 MB 以內的 UTF-8 TXT。')
        const rows=pasted(new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer()))
        if(!rows.length||rows.length>5000||rows.some(x=>x.text.length>120000||x.t>=31536000))throw Error('請檢查文字內容及時間碼，最多 5,000 筆。')
        if(!root.isConnected||doc!==current()||!$('dialog').open)return
        if(!confirm('將 '+rows.length+' 筆手記加入本機？這一步不會上傳。'))return
        await readNotes(doc,rows,created,f.name.slice(0,-4).slice(0,96))
        $('syncAbout').textContent='目前開啟　'+doc.title
        show('已匯入 '+rows.length+' 筆手記。請關閉面板查看原文，或選擇同步方式。')
      }catch(err){show(err.message)}finally{working=false;lock(false)}
    }
    $('syncExport').onclick=()=>run('export')
    $('syncImport').onclick=()=>$('syncPick').click()
    $('syncPick').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)run('import',f)}
    $('syncDav').onclick=()=>run('dav')
    return ()=>{
      controller?.abort()
      for(const el of controls)if(el.tagName==='INPUT')el.value=''
      root.replaceChildren()
    }
  }
  bind()
  return {open,stop}
}
