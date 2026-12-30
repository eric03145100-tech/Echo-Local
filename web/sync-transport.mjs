// One v1 envelope is one UTF-8 JSON value. No account, title, timestamps or sync
// metadata go in the clear. Algorithm parameters are fixed here, never negotiated.
const PLAIN=8*1024*1024, B64=4*Math.ceil((PLAIN+16)/3), LIMIT=B64+512
const enc=new TextEncoder()
const utf8=data=>new TextDecoder('utf-8',{fatal:true}).decode(data)
const profile={v:1,cipher:'AES-256-GCM',kdf:'PBKDF2-SHA256',rounds:600000}
const additionalData=enc.encode('Echo Local .esync / '+JSON.stringify(profile))
const bad='同步檔格式不符或內容不完整。請保留原檔並確認版本。'
const large='同步檔過大。單次同步的文字資料上限為 8 MiB。'
const offline='無法連線到 WebDAV。請確認聯網設定、網址與跨來源權限。'
function checkPass(pass){
  if(typeof pass!=='string'||Array.from(pass).length<12||!pass.trim())
    throw Error('同步密語請使用至少 12 個字元，不可全為空白。')
  if(!globalThis.crypto?.subtle)throw Error('此環境不支援 Web Crypto。請改用支援的安全網頁或本機環境。')
}
function base64(data){
  // The chunk size is divisible by three so only the final chunk needs padding.
  const parts=[]
  for(let i=0;i<data.length;i+=12288)
    parts.push(btoa(String.fromCharCode(...data.subarray(i,i+12288))))
  return parts.join('')
}
function decode(s){
  let bin
  try{bin=atob(s)}catch{throw Error(bad)}
  const out=new Uint8Array(bin.length)
  for(let i=0;i<bin.length;i++)out[i]=bin.charCodeAt(i)
  if(base64(out)!==s)throw Error(bad)
  return out
}
async function derive(pass,salt,usage){
  const material=enc.encode(pass)
  try{
    const key=await crypto.subtle.importKey('raw',material,'PBKDF2',false,['deriveKey'])
    return await crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:profile.rounds,hash:'SHA-256'},
      key,{name:'AES-GCM',length:256},false,[usage])
  }finally{material.fill(0)}
}
function envelope(str){
  if(typeof str!=='string'||!str)throw Error(bad)
  if(str.length>LIMIT||enc.encode(str).length>LIMIT)throw Error(large)
  let e
  try{e=JSON.parse(str)}catch{throw Error(bad)}
  if(!e||typeof e!=='object'||Object.keys(e).length!==7||
    Object.entries(profile).some(([k,v])=>e[k]!==v)||
    typeof e.salt!=='string'||e.salt.length!==24||typeof e.iv!=='string'||e.iv.length!==16||
    typeof e.data!=='string'||e.data.length<24||e.data.length>B64)throw Error(bad)
  const salt=decode(e.salt),iv=decode(e.iv),data=decode(e.data)
  if(salt.length!==16||iv.length!==12||data.length<=16||data.length>PLAIN+16)throw Error(bad)
  return {salt,iv,data}
}
export async function seal(value,pass){
  checkPass(pass)
  let s
  try{s=JSON.stringify(value)}catch{}
  if(typeof s!=='string')throw Error('無法把筆記轉成 JSON，請檢查資料。')
  if(s.length>PLAIN)throw Error(large)
  const plain=enc.encode(s)
  if(plain.length>PLAIN)throw Error(large)
  const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12))
  try{
    const key=await derive(pass,salt,'encrypt')
    const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData,tagLength:128},key,plain)
    return JSON.stringify({...profile,salt:base64(salt),iv:base64(iv),data:base64(new Uint8Array(data))})
  }catch{throw Error('本機加密失敗，未產生同步檔。')}
  finally{plain.fill(0)}
}
export async function unseal(str,pass){
  checkPass(pass)
  const {salt,iv,data}=envelope(str)
  let plain
  try{
    const key=await derive(pass,salt,'decrypt')
    plain=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData,tagLength:128},key,data))
    return JSON.parse(utf8(plain))
  }catch{throw Error('無法解密。請確認同步密語是否正確，或檔案是否完整。')}
  finally{plain?.fill(0)}
}
const strong=s=>typeof s==='string'&&/^"[!#-~]*"$/.test(s)
function stop(signal){if(signal?.aborted)throw Error('同步已取消。')}
async function readText(r,signal){
  const n=r.headers.get('Content-Length')
  if(n!==null&&(!/^\d+$/.test(n)||Number(n)>LIMIT)){
    await r.body?.cancel().catch(()=>{})
    throw Error(large)
  }
  if(!r.body?.getReader)throw Error('無法安全讀取同步檔。請確認瀏覽器支援串流。')
  const reader=r.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true})
  let size=0,text=''
  try{
    while(true){
      stop(signal)
      const {value,done}=await reader.read()
      stop(signal)
      if(done)break
      size+=value.byteLength
      if(size>LIMIT)throw Error(large)
      text+=decoder.decode(value,{stream:true})
    }
    text+=decoder.decode()
  }catch{
    await reader.cancel().catch(()=>{})
    stop(signal)
    throw Error(size>LIMIT?large:'讀取同步檔失敗，請確認網路連線與檔案內容。')
  }finally{reader.releaseLock()}
  if(!text)throw Error(bad)
  return text
}
// Inject Echo's gated serviceFetch. Never bypass the user's network switch.
export function davClient({folder,name,user='',password='',signal},request){
  if(typeof request!=='function')throw Error('缺少聯網服務。')
  if(typeof name!=='string'||!/^[A-Za-z0-9_-]{1,48}$/.test(name))
    throw Error('工作區代號限 1 至 48 個英文字母、數字、連字號或底線。')
  const path=typeof folder==='string'?folder.trim():''
  let u
  try{u=new URL(path)}catch{}
  if(!u||u.protocol!=='https:'||!/^https:\/\/[^/]/i.test(path)||u.username||u.password||
     /[?#\\\u0000-\u001f\u007f]/.test(path)||!path.endsWith('/')||!u.pathname.endsWith('/'))
    throw Error('請輸入以 / 結尾的 HTTPS WebDAV 資料夾，網址不可含帳密、查詢參數或錨點。')
  if(typeof user!=='string'||typeof password!=='string'||(!user&&password)||/[:\r\n]/.test(user))
    throw Error('請檢查 WebDAV 帳號與密碼。帳號不可含冒號或換行。')
  const url=new URL('echo-'+name+'.esync',u).href
  async function send(method,headers,body){
    stop(signal)
    if(user)headers.Authorization='Basic '+base64(enc.encode(user+':'+password))
    let r
    try{
      r=await request(url,{method,headers,body,signal,redirect:'error',cache:'no-store',
        credentials:'omit',referrerPolicy:'no-referrer'})
    }catch{stop(signal);throw Error(offline)}
    stop(signal)
    if(!r||r.redirected||(r.url&&r.url!==url)||r.status>=300&&r.status<400)
      throw Error('已拒絕 WebDAV 重新導向。請填入最終的 HTTPS 網址。')
    if(r.status===409||r.status===412)
      throw Object.assign(Error('遠端版本已有變動或發生衝突。請重新讀取後再合併。'),{code:'CONFLICT'})
    if(method==='GET'&&r.status===404)return null
    if(!(method==='GET'?[200]:[200,201,204]).includes(r.status))
      throw Error('WebDAV 回應異常（HTTP '+r.status+'）。請確認帳密、資料夾與讀寫權限。')
    return r
  }
  return {
    url,
    async get(){
      const r=await send('GET',{})
      if(!r)return null
      const etag=r.headers.get('ETag')
      if(!strong(etag)){
        await r.body?.cancel().catch(()=>{})
        throw Error('無法取得強 ETag。請確認 WebDAV 支援版本比對並允許瀏覽器讀取 ETag。')
      }
      return {etag,text:await readText(r,signal)}
    },
    async put(text,etag){
      if(etag!==null&&!strong(etag))throw Error('需先取得強 ETag 才能更新，已停止寫入。')
      stop(signal)
      envelope(text)
      const headers={'Content-Type':'application/octet-stream',
        ...(etag===null?{'If-None-Match':'*'}:{'If-Match':etag})}
      const r=await send('PUT',headers,text)
      const next=r.headers.get('ETag')
      await r.body?.cancel().catch(()=>{})
      return {etag:strong(next)?next:null}
    }
  }
}
