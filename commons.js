import {networkOn,serviceFetch} from './network.js'

const domain='https://commons.wikimedia.org'
const plain=s=>String(s||'').replace(/<[^>]*>/g,' ').replace(/&(?:amp|quot|#39|nbsp);/g,x=>({'&amp;':'&','&quot;':'"','&#39;':"'",'&nbsp;':' '}[x])).replace(/\s+/g,' ').trim()
function photo(page){
 const info=page.imageinfo?.[0],meta=info?.extmetadata
 if(!meta||!['image/jpeg','image/png'].includes(info.mime))return
 const field=k=>plain(meta[k]?.value)
 const author=field('Artist'),license=field('LicenseShortName')
 if(!author||author.length>1500||field('Restrictions')||field('NonFree')==='true')return
 const cc=/^CC (BY(?:-SA)?) ([1-4]\.0|2\.5)$/i.exec(license)
 const path=cc?'licenses/'+cc[1].toLowerCase()+'/'+cc[2]:/^CC0(?: 1\.0)?$/i.test(license)?'publicdomain/zero/1.0':/^Public domain$/i.test(license)?'publicdomain/mark/1.0':null
 if(!path)return
 const licenseURL='https://creativecommons.org/'+path+'/'
 const declared=field('LicenseUrl').replace(/^http:/,'https:').replace(/\/?$/,'/')
 if(field('LicenseUrl')&&declared!==licenseURL)return
 const sourceURL=info.descriptionurl,src=info.thumburl
 if(!/^https:\/\/commons\.wikimedia\.org\/wiki\/File:[^\s]+$/i.test(sourceURL)||!/^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/[^\s]+$/i.test(src))return
 if(!(info.thumbwidth>0&&info.thumbheight>0&&info.thumbwidth*info.thumbheight<=4000000))return
 const label=plain(page.title).replace(/^File:/i,'')
 const caption=field('ImageDescription').slice(0,360)||label
 const attribution=field('Attribution')
 if(attribution.length>1500)return
 const credit=[author,attribution!==author?attribution:'',license,licenseURL].filter(Boolean).join(' · ')
 return {label,src,sourceURL,credit,caption}
}
async function request(url,signal,limit){
 const res=await serviceFetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'})
 if(!res.ok||Number(res.headers.get('content-length'))>limit)throw Error()
 const blob=await res.blob()
 if(!networkOn()||signal.aborted||blob.size>limit)throw Error()
 return blob
}
async function raster(src,signal){
 const blob=await request(src,signal,3500000)
 if(!/^image\/(jpeg|png)$/i.test(blob.type))throw Error()
 const image=new Image(),url=URL.createObjectURL(blob)
 try{
  image.src=url;await image.decode()
  if(!image.naturalWidth||image.naturalWidth*image.naturalHeight>4000000)throw Error()
  const canvas=document.createElement('canvas')
  canvas.width=image.naturalWidth;canvas.height=image.naturalHeight
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.drawImage(image,0,0)
  const data=canvas.toDataURL('image/jpeg',.84)
  if(!data.startsWith('data:image/jpeg;base64,'))throw Error()
  return data
 }finally{URL.revokeObjectURL(url)}
}
export function mountCommons({$,doc,save,blocked,say,anchor}){
 const create=(tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;return e}
 const box=create('details'),form=create('form'),query=create('input'),submit=create('button','搜尋'),out=create('div'),status=create('p')
 box.id='commonsSearch'
 form.className='row';query.type='search';query.maxLength=100;query.placeholder='公開關鍵字，例如 珊瑚礁';query.setAttribute('aria-label','搜尋 Wikimedia Commons')
 query.style.cssText='flex:1;min-width:0'
 out.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:12px'
 status.setAttribute('role','status')
 form.append(query,submit)
 box.append(create('summary','找授權配圖'),create('small','搜尋會送出你輸入的關鍵字給 Wikimedia Commons。請勿輸入私人資料，使用前請核對原圖授權。'),form,status,out)
 anchor.after(box)
 let job
 const offline='連網已關閉，請先開啟連網。'
 function refresh(){
  job?.abort();out.replaceChildren()
  query.disabled=submit.disabled=!networkOn()
  status.textContent=networkOn()?'':offline
 }
 refresh();window.addEventListener('echo-network',refresh)
 function card(item,img,target){
  const {label,credit,caption,sourceURL}=item
  const el=create('div'),image=create('img'),link=create('a','核對來源及授權 ↗'),insert=create('button','插入配圖')
  image.src=img;image.alt=caption;image.style.cssText='width:100%;height:142px;object-fit:contain;border-radius:9px;background:#f3f2ea'
  el.style.cssText='min-width:0;overflow-wrap:anywhere;display:grid;align-content:start;gap:6px'
  link.href=sourceURL;link.target='_blank';link.rel='noopener noreferrer'
  link.onclick=e=>{if(!networkOn())e.preventDefault()}
  insert.type='button'
  insert.onclick=async()=>{
   if(blocked()||target!==doc()||!networkOn()){say('請結束目前的操作，並在原筆記重新搜尋。');return}
   insert.disabled=true
   const row={id:crypto.randomUUID(),kind:'授權配圖',label,img,t:null,asset:true,sourceURL,credit,caption,
    text:caption+'\n'+label+' · '+credit+'\nWikimedia Commons · 已縮放並轉為 JPEG\n'+sourceURL}
   target.events.push(row)
   try{await save();insert.textContent='已插入';say('已插入配圖與授權來源。')}
   catch{
    const i=target.events.indexOf(row);if(i>=0)target.events.splice(i,1)
    insert.disabled=false;say('配圖儲存失敗，請確認本機空間。')
   }
  }
  el.append(image,create('strong',label),create('small',credit),link,insert)
  out.append(el)
 }
 form.onsubmit=async e=>{
  e.preventDefault()
  if(!networkOn())return refresh()
  if(blocked()){status.textContent='請先結束目前的操作。';return}
  const term=query.value.trim()
  if(!term){status.textContent='請輸入公開關鍵字。';return}
  job?.abort();job=new AbortController()
  const task=job,target=doc(),timer=setTimeout(()=>task.abort(),30000)
  const current=()=>task===job&&networkOn()&&doc()===target
  out.replaceChildren();status.textContent='正在搜尋公開圖片…'
  const params=new URLSearchParams({action:'query',format:'json',formatversion:'2',origin:'*',generator:'search',gsrsearch:term+' filetype:bitmap',gsrnamespace:'6',gsrlimit:'16',prop:'imageinfo',iiprop:'url|mime|extmetadata',iiurlwidth:'960',iiurlheight:'960',iiextmetadatalanguage:'en',iiextmetadatafilter:'Artist|Attribution|ImageDescription|LicenseShortName|LicenseUrl|Restrictions|NonFree'})
  try{
   const response=await request(domain+'/w/api.php?'+params,task.signal,3000000)
   const data=JSON.parse(await response.text())
   if(data.error||!data.batchcomplete&&!data.query)throw Error()
   const items=(data.query?.pages||[]).sort((a,b)=>a.index-b.index).map(photo).filter(Boolean).slice(0,6)
   let total=0
   if(!items.length){if(current())status.textContent='沒有符合條件且授權明確的圖片。';return}
   const load=async()=>{
    while(items.length&&current()&&!task.signal.aborted){
     const item=items.shift()
     try{
      const img=await raster(item.src,task.signal)
      if(current()&&!task.signal.aborted){card(item,img,target);total++}
     }catch{}
    }
   }
   await Promise.all([load(),load()])
   if(current())status.textContent=total?'已載入 '+total+' 張可核對授權的圖片。':'圖片無法載入，請稍後再試。'
  }catch{if(current())status.textContent='無法連線或讀取 Wikimedia Commons，請稍後再試。'}
  finally{
   clearTimeout(timer)
   if(job===task&&networkOn()&&doc()!==target){out.replaceChildren();status.textContent='筆記已切換，請重新搜尋。'}
  }
 }
}
