import {mediaType} from './media-formats.mjs'
// Preserve the original event as the unit of evidence. No outside image or draft is a classroom claim.
const skip=new Set(['授權配圖','AI 草稿','未讀取','復原提示','教材定位','說話者分段'])
export const usable=e=>typeof e.text==='string'&&e.text.trim()&&!e.unknown&&!e.speakerAuto&&!skip.has(e.kind)&&!e.ocr&&!/^(請回聽這個時間點。|此刻已標記，請回聽原音。|不清楚，這頁沒有可讀文字。|不清楚（)/.test(e.text)
export function steps(text){
 if(!text||/[？?]|順序不定|順序不限|並非|不一定|不是先|不用先|不需要先/.test(text))return []
 const t=text.trim()
 const split=/\s*(?:→|->|⇒)\s*/
 let a=[]
 if(split.test(t))a=t.split(split)
 else if(/(?:^|[：:。；\n])\s*(?:首先|先|第一步)/.test(t)){
  const s=t.replace(/^[^。\n]{0,28}[：:]\s*(?=首先|先|第一步)/,'')
  if(!/^(?:首先|先|第一步)/.test(s))return []
  a=s.split(/[，,、。；;\n]\s*(?=再|接著|然後|其次|最後|之後|第[二三四五]步)/)
 }else if(/^(?:1[.、]|一、)/.test(t))a=t.split(/[；;\n]\s*(?=[2-5][.、]|[二三四五]、)/)
 return a.length>=2&&a.length<=5&&a.every(x=>x.trim().length&&x.length<105)?a.map(x=>x.trim()):[]
}
export function topics(rows){
 const groups=[
  ['概念與定義',/定義|稱作|指的是|所謂|稱為|代表了|意思是|意義|概念|理論/],
  ['方法與步驟',/步驟|程序|流程|首先|接著|然後|第一步|方法|→|->|⇒/],
  ['舉例與應用',/例如|舉例|比如|案例|比方|實例|實作|應用/],
  ['比較與推論',/不同|相同|差異|比較|相較|因為|所以|由於|推論|因此|結論/],
  ['數據與條件',/\d\s*(?:%|％|公分|公尺|公斤|倍|分鐘|小時|毫秒|平方|歲|℃|度|cm|mm|kg|mg|Hz|件|人|組|次)|條件|例外|限制/i],
  ['作業與評量',/作業|繳交|報告|負責|截止|考試|評量|期末|期中|配分|繳交/],
  ['問題與待查',/[？?]|不確定|不清楚|疑問|待查|待確認/]
 ]
 const out=groups.map(([name])=>[name,[]]);out.push(['其他課堂內容',[]])
 for(const e of rows.filter(usable)){
  const i=e.task?5:groups.findIndex(([,pattern])=>pattern.test(e.text))
  out[i<0?out.length-1:i][1].push(e)
 }
 return out.filter(([,a])=>a.length)
}
export function figures(rows,title,source,kind){
 const content=rows.filter(usable)
 const out=[]
 const add=(type,name,caption,nodes)=>out.push({type,name,caption,nodes})
 for(const e of content){
  const a=steps(e.text)
  if(a.length)add('steps','步驟流程','依照 '+source(e)+' 記載的先後順序繪製。',a.map((t,i)=>({title:'步驟 '+(i+1),detail:t,source:source(e)})))
  if(out.length===3)break
 }
 const map=topics(content)
 if(map.length>=2){
  const selected=map.slice(0,4)
  add('map','概念分布','依課堂內容分類。連線只表示歸類。',[{title:title||kind,detail:'課堂主題',source:''},...selected.map(([name,a])=>({title:name,detail:a[0].text,source:source(a[0])}))])
 }
 const timed=content.filter(e=>Number.isFinite(e.t))
 if(timed.length>=2&&timed[0].t!==timed.at(-1).t){
  const n=Math.min(timed.length,5),points=Array.from({length:n},(_,i)=>timed[Math.round(i*(timed.length-1)/(n-1))])
  add('timeline','課堂時間線','依錄音時間取樣，完整內容見文末。',points.map(e=>({title:source(e),detail:e.text,source:e.label||e.kind})))
 }
 return out
}

// Show the actual next operation. Never offer a blank handout for untranscribed audio.
export function lessonAction(doc,{made,building,pending,processing,active,loading}={}){
 const rows=doc.events
 if(active||(!doc.parts&&!rows.length&&!loading))return null
 if(building)return {key:'wait',label:'生成中…'}
 if(pending)return {key:'wait',label:'轉寫中 · '+pending+' 段'}
 if(processing)return {key:'wait',label:'處理中…'}
 if(made)return {key:'show',label:'查看講義'}
 if(rows.some(usable))return {key:'generate',label:'生成講義'}
 if(doc.parts)return {key:'transcribe',label:'執行轉寫'}
 if(rows.some(e=>e.img&&e.kind!=='授權配圖'))return {key:'verify',label:'核對圖片文字'}
 if(loading&&mediaType({name:loading})==='video')return {key:'caption',label:'匯入字幕'}
 return {key:'note',label:'補上筆記'}
}
