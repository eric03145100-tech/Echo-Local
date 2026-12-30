import {networkOn,serviceFetch,offlineMessage} from './network.js'
// No credentials are saved. The operating system owns Drive and Dropbox sign-in.
export function targetURL(raw){
 const u=new URL(raw.trim())
 if(u.protocol!=='https:'||u.username||u.password||u.hash||u.search||!u.pathname.endsWith('/'))throw Error('請填入以 / 結尾的 HTTPS WebDAV 資料夾，不含帳密或查詢參數。')
 return u
}
export function mountStorage({button,modal,guard,bundle,restore,current,save,privateSync}){
 const get=k=>document.getElementById(k)
 button.textContent='儲存與備份'
 button.onclick=guard(async()=>{
  await save()
  modal('儲存與備份','<p>錄音、照片、筆記及逐字稿預設保存在這台裝置。清除網站資料、移除 App 或更換瀏覽器可能使資料遺失。</p><p id="diskState"></p><button id="protect">要求保留本機資料</button><hr><h3>備份目前檔案</h3><p>備份含原音、圖片與文字，不含模型金鑰。ZIP 未加密，請存放在私人資料夾。</p><select id="place" aria-label="備份位置"><option>本機檔案</option><option>Google Drive</option><option>Dropbox</option><option>其他檔案空間</option><option>WebDAV 託管空間</option></select><p id="guide"></p><div id="dav" hidden><input id="host8" type="url" placeholder="https://example.org/dav/echo/" aria-label="WebDAV 資料夾"><input id="user8" autocomplete="off" placeholder="帳號"><input type="password" id="pass8" autocomplete="off" placeholder="應用程式密碼"><input id="file8" placeholder="還原時填寫完整 ZIP 檔名"></div><div class="row"><button class="primary" id="export8">準備備份</button><button id="import8">還原副本</button><input type="file" id="pick8" accept=".zip,application/zip" hidden></div><p id="result8" role="status"></p><div id="ready8" class="row"></div>'+(privateSync?'<hr><button id="sync8">私人空間與雙向同步</button>':''))
  const disk=get('diskState'),place=get('place'),msg=get('result8'),ready=get('ready8'),out=get('export8'),back=get('import8'),pick=get('pick8')
  if(privateSync)get('sync8').onclick=privateSync
  const storage=navigator.storage
  const state=async()=>{
   const info=await storage?.estimate?.().catch(()=>null)
   const keep=await storage?.persisted?.().catch(()=>false)
   disk.textContent=(keep?'瀏覽器已允許保留資料':'建議定期備份')+(info?.usage!=null?' · 本機使用約 '+Math.ceil(info.usage/1048576)+' MB':'')
  }
  get('protect').hidden=!storage?.persist
  get('protect').onclick=async()=>{const ok=await storage.persist().catch(()=>false);await state();msg.textContent=ok?'已要求保留。':'系統未允許永久保留，請另存備份。'}
  state()
  let blobURL
  function clear(){ready.replaceChildren();msg.textContent='';if(blobURL)URL.revokeObjectURL(blobURL)}
  get('dialog').addEventListener('close',()=>{getSecret.value='';if(blobURL)setTimeout(()=>URL.revokeObjectURL(blobURL),30000)},{once:true})
  const getSecret=get('pass8')
  const dav=()=>place.selectedIndex===4
  place.onchange=()=>{
   clear();get('dav').hidden=!dav()
   get('guide').textContent=dav()&&!networkOn()?offlineMessage:dav()?'需支援 HTTPS、跨來源 GET 和 PUT。帳密僅用於此次操作，無自動同步。':'在系統檔案或分享選單選擇「'+place.value+'」。若未列出，先安裝並登入該服務，或下載後自行移入。此處為手動備份。'
   out.textContent=dav()?'上傳新備份':'準備備份'
  }
  place.onchange()
  async function transfer(name,body){
   if(!networkOn())throw Error(offlineMessage)
   const folder=targetURL(get('host8').value)
   if(!/^[^\\/?#%]+\.zip$/i.test(name)||name.length>180)throw Error('請填入有效 ZIP 檔名。')
   const url=new URL(encodeURIComponent(name),folder)
   if(!confirm((body?'上傳目前檔案至 ':'讀取備份自 ')+url.href+'？'))return
   const headers=body?{'Content-Type':'application/zip','If-None-Match':'*'}:{}
   if(get('user8').value)headers.Authorization='Basic '+btoa(String.fromCharCode(...new TextEncoder().encode(get('user8').value+':'+getSecret.value)))
   getSecret.value=''
   const r=await serviceFetch(url,{method:body?'PUT':'GET',body,headers,redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'})
   if(!r.ok)throw Error('儲存服務回應 '+r.status)
   if(body){msg.textContent='伺服器已接收 '+name;get('file8').value=name}
   else{if(+r.headers.get('Content-Length')>850000000)throw Error('檔案過大');await restore(new Uint8Array(await r.arrayBuffer()))}
  }
  function action(fn){return async()=>{
   clear();out.disabled=back.disabled=place.disabled=true
   try{await fn()}catch(e){msg.textContent='未完成。'+e.message}
   finally{out.disabled=back.disabled=place.disabled=false}
  }}
  out.onclick=action(async()=>{
   const s=current()
   if(!s.parts&&!s.events.length&&!s.draft&&!s.title)throw Error('請先從檔案庫開啟一份紀錄。')
   const name='Echo-'+s.id.slice(0,8)+'-'+Date.now()+'.zip'
   const file=new File([await bundle()],name,{type:'application/zip'})
   if(dav()){await transfer(name,file);return}
   msg.textContent='已準備好，請在系統選單完成另存。'
   const make=(name,fn)=>{const b=document.createElement('button');b.textContent=name;b.onclick=async()=>{try{await fn()}catch(e){msg.textContent=e.name==='AbortError'?'已取消':'未完成。'+e.message}};ready.append(b)}
   if(window.showSaveFilePicker)make('選擇位置',async()=>{const h=await showSaveFilePicker({suggestedName:name});const w=await h.createWritable();await w.write(file);await w.close();msg.textContent='已寫入 '+h.name+'。雲端同步狀態請至該服務確認。'})
   if(navigator.canShare?.({files:[file]}))make('分享或儲存至檔案',()=>navigator.share({files:[file]}))
   const a=document.createElement('a');a.download=name;a.textContent='另存 ZIP';a.className='btn';a.href=blobURL=URL.createObjectURL(file);ready.append(a)
  })
  back.onclick=action(async()=>dav()?transfer(get('file8').value.trim()):pick.click())
  pick.onchange=action(async()=>{const f=pick.files[0];if(!f)return;pick.value='';if(f.size>850000000)throw Error('檔案過大');await restore(new Uint8Array(await f.arrayBuffer()))})
 })
}
