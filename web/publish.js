import {diagram} from './diagram.js'
import {usable,topics,figures} from './lesson.js'
import {Document,Paragraph,TextRun,HeadingLevel,ImageRun,Packer,jsPDF} from './vendor.js'
const esc=s=>String(s).replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';')
const patterns={
'小組討論':'討論焦點/討論|問題|提議|建議;共識與分歧/決定|同意|不同意|保留|決議;分工與期限/負責|分工|繳交|截止|下週',
'設計評圖':'設計構想/概念|構想|設計|意象;老師回饋/建議|問題|老師|評圖|不清楚;修改與繳交/改|調整|補|繳交|下週|尺寸',
'一般筆記':'主要內容/重點|主要|提到|討論;問題與想法/問題|想法|為什麼|如何;後續事項/需要|待辦|下次|提醒',
'大學講義':'概念與定義/定義|稱為|意思|概念|理論;例證與方法/例|方法|比較|實驗|因為;評量與作業/考|作業|繳交|報告',
'考前複習':'名詞解釋/定義|名詞|稱為;比較與應用/差異|比較|例|應用;老師提到的評量/考試|期中|期末|配分',
'舞台與燈光':'空間與尺寸/舞台|舞臺|公分|比例|走位|尺寸;燈位與技術/燈|光|Cue|DMX|電;修正與驗收/改|調整|確認|注意',
'戲劇文本':'人物與動機/角色|人物|主角|欲望|動機;情節與衝突/幕|場|衝突|轉折;文本與詮釋/臺詞|台詞|象徵|文本|作者',
'實驗紀錄':'目的與假設/目的|假設;材料與流程/材料|步驟|方法;結果與誤差/結果|誤差|觀察',
'田野觀察':'時間與場域/地點|時間|場地;實際觀察/看到|觀察|發現;疑問與反思/疑問|可能|反思',
'教學回顧':'教學目標/目標|學習;學生回饋/學生|問題|回答;下次調整/下次|修正',
'研究訪談':'問題與脈絡/為什麼|如何|背景;經驗與說法/覺得|認為|曾經;追問/請問|還有|補充',
'專案會議':'進度/進度|完成;決策與依據/決議|同意|決定;待辦與負責人/負責|截止|待辦',
'個案交接':'原文紀錄/個案|主訴|自述;已提及的處置/處理|執行;交接與待核/交接|核對|待確認',
'法規研討':'法條與爭點/條|法|爭點;意見與依據/主張|根據|認為;未決事項/尚未|待確認',
'財務簡報':'數據與單位/元|萬|百分|%;期間與比較/年|季|月;風險/變動|風險',
'排練筆記':'場次與走位/場|幕|走位;表演回饋/表演|動作|情緒;下次排練/下次|調整|排練'}
const more={
'備課與教材':'課程目標 教材 活動','學生提問':'疑問 回答 後續','文獻研討':'作者 方法 限制','進度與風險':'里程碑 風險 因應','需求訪談':'需求 痛點 驗收','設計評圖':'概念 評論 修改','技術交接':'規格 操作 異常','品質檢討':'瑕疵 原因 改善','工地紀錄':'施工 工安 驗收','產品設計':'使用者 原型 測試','督導討論':'個案 督導 追蹤','衛教課程':'說明 注意 提問','政策公聽會':'提案 意見 回應','案件紀錄':'事實 證據 進度','內控稽核':'流程 缺失 改善','經營會議':'業績 成本 決議','客戶訪談':'客戶 需求 回覆','服務交接':'狀況 處理 交接','銷售培訓':'產品 提問 示範','採訪紀錄':'背景 受訪 補充','影音企劃':'腳本 鏡頭 剪輯','現場巡查':'地點 異常 改善','作業交班':'完成 未完成 交接','服務訓練':'流程 案例 練習'}
const custom=new Map()
export function register(key,names){
 if(typeof key==='string'&&/^(自訂|技能) · /.test(key)&&Array.isArray(names)&&names.every(n=>typeof n==='string'&&n.length<=32))custom.set(key,names.slice(0,10))
}
export function headings(k){return custom.get(k)|| patterns[k]?.split(';').map(x=>x.split('/')[0])||more[k]?.split(' ')||['主題','待辦']}
export function sections(kind,rows){
 if(custom.has(kind))return custom.get(kind).map(name=>{
  let keys=[name,...(name.match(/[一-龥]{2}|[a-z0-9]+/ig)||[])]
  if(/尺寸|比例/.test(name))keys.push('公分','公尺','毫米','cm','mm','比例','台口')
  if(/要求|建議|意見|回饋/.test(name))keys.push('應該','老師','改成','建議','調整')
  if(/作業|期限|待辦/.test(name))keys.push('繳交','下週','截止','負責','記得')
  return [name,rows.filter(e=>keys.some(k=>e.text.toLowerCase().includes(k.toLowerCase())))]
 })
 const rules=patterns[kind]||more[kind]?.split(' ').map(k=>k+'/'+k).join(';')||'主題/主題|討論|說明;待辦/待辦|需要|完成'
 return rules.split(';').map(part=>{const [name,reg]=part.split('/'),match=RegExp(reg,'i');return [name,rows.filter(e=>match.test(e.text))]})
}
function blocks(s,review,{priority,clock,learned}){
 const rows=s.events.slice().sort((a,b)=>(a.t??-1)-(b.t??-1)),out=[],h=t=>out.push(['h',t]),p=t=>out.push(['p',String(t)])
 const index=new Map(rows.map((e,i)=>[e,String(i+1).padStart(2,'0')]))
 const source=e=>(Number.isFinite(e.t)?clock(e.t):'紀錄')+' · #'+index.get(e)
 const tag=e=>(Number.isFinite(e.t)?'['+clock(e.t)+'] ':'')+'#'+index.get(e)+' '+(e.star?'★ ':'')+(e.label||e.kind)+'　'
 const kind=review?'考前複習':s.template
 const content=rows.filter(usable)
 const voice=rows.filter(e=>e.kind==='錄音初稿'||e.kind==='精轉'||e.subtitle===true)
 const highlights=content.filter(priority)
 out.push(['title',s.title||s.course||kind])
 if(Array.isArray(s.tags)&&s.tags.length)p(s.tags.slice(0,20).map(t=>'#'+String(t).slice(0,48)).join('　'))
 p([s.course,kind,'錄音 '+clock(s.length),rows.length+' 筆紀錄'].filter(Boolean).join('　·　'))
 p('每筆資料以 # 編號連回文末原始紀錄。語音初稿、圖片辨識和 AI 草稿仍需核對。')
 if(s.failed||s.parts&&!voice.length||rows.some(e=>e.unknown||e.kind==='未讀取'))p('本堂有尚未確認的內容，請參閱末尾核對清單。')
 h('01　課堂導讀')
 const pics=rows.filter(e=>e.img&&e.kind==='授權配圖')
 const cats=topics(content)
 if(!cats.length)p('缺少可整理的文字，課堂內容不清楚。請核對附件或補充筆記。')
 for(const [title,items] of cats){
  const e=items.find(e=>e.star)||items[0]
  out.push(['sub',title+'　·　'+items.length+' 筆'])
  p(tag(e)+e.text.slice(0,340)+(e.text.length>340?'…':''))
 }
 const tasks=content.filter(e=>e.task||/繳交|截止|期限|下週|考試|待辦/.test(e.text))
 if(tasks.length){
  out.push(['sub','作業、期限與提醒'])
  for(const e of tasks)p(tag(e)+(e.task?(e.done?'已完成　':'待完成　'):'')+e.text)
 }
 const charts=figures(content,s.title||s.course,source,kind)
 if(charts.length||pics.length){
  h('02　圖解與參考資料')
  let n=0
  for(const f of charts){
   const caption='圖 '+(++n)+'　'+f.name+'　·　'+f.caption
   out.push(['img',diagram(f.type,f.nodes),caption])
   p(caption)
   if(f.type==='steps')for(const node of f.nodes)p(node.title+'　'+node.detail)
  }
  for(const e of pics){
   out.push(['img',e.img,e.caption||e.label])
   p('圖 '+(++n)+'　外部參考配圖　·　'+(e.caption||e.label||'')+'（#'+index.get(e)+'）')
   p(e.text||'來源不清楚')
  }
 }
 h((charts.length||pics.length?'03':'02')+'　'+kind+' · 逐項整理')
 const grouped=sections(kind,content),used=new Set()
 const full=(name,found)=>{
  out.push(['sub',name])
  if(!found.length)p('沒有對應紀錄，內容不清楚。')
  for(const e of found){
   if(used.has(e)){p('另見 '+source(e));continue}
   used.add(e)
   p(tag(e)+e.text)
  }
 }
 for(const [name,found] of grouped)full(name,found)
 for(const [name,a] of cats){const rest=a.filter(e=>!used.has(e));if(rest.length)full('補充 · '+name,rest)}
 const terms=new Map()
 for(const e of content){
  const matches=e.text.matchAll(/(?:^|[。！？；\n])([^，。!?！？；：\s]{2,10}?)(?:指的是|是指|稱為|的定義是)/gu)
  for(const [,word] of matches){
   if(!terms.has(word))terms.set(word,new Set())
   terms.get(word).add(e)
  }
 }
 for(const e of content)for(const word of (e.hits||[])){
  if(typeof word!=='string'||word.length<2||['報告','作業','期末','期中','例如','定義','老師','注意'].includes(word)||!e.text.includes(word))continue
  if(!terms.has(word))terms.set(word,new Set())
  terms.get(word).add(e)
 }
 if(terms.size){
  out.push(['sub','名詞索引與課堂用法'])
  for(const [word,set] of [...terms].sort((a,b)=>b[1].size-a[1].size).slice(0,35)){
   const a=[...set],e=a[0],at=e.text.indexOf(word),line=e.text.slice(Math.max(0,at-34),at+word.length+62)
   p(word+'　·　'+a.slice(0,4).map(source).join('、')+'\n'+(at>34?'…':'')+line+(at+word.length+62<e.text.length?'…':''))
  }
 }
 const num=n=>String(n+(charts.length||pics.length?1:0)).padStart(2,'0')
 h(num(3)+'　概念關聯與自我測驗')
 let seen=new Set(),qs=0
 for(let e of [...highlights,...content]){
 let key=[...terms.keys()].find(w=>terms.get(w).has(e)&&!seen.has(w))
 if(!key||!e.text)continue;seen.add(key);qs++
 out.push(['sub',qs+'　'+key+' → '+(e.label||e.kind)+' → '+source(e)])
 p('練習題（依原文挖空）　'+e.text.slice(Math.max(0,e.text.indexOf(key)-45),Math.max(0,e.text.indexOf(key))+90).replaceAll(key,'＿＿＿'))
 p('對照答案　'+key)
 if(qs>=20)break
 }
 if(!qs){
 for(let e of content.slice(0,5)){p('自我練習　回想 '+clock(e.t)+' 記錄了什麼？');p('原文對照　'+e.text.slice(0,240))}
 }
 h(num(4)+'　完整時間軸與附件')
 for(let e of rows){
 out.push(['sub',tag(e)+(e.ocr?' · '+e.ocr:'')]);if(e.img&&e.kind!=='授權配圖')out.push(['img',e.img,e.label||e.kind])
 if(e.text)p(e.text)
 if(e.task)p(e.done?'已完成':'待完成')
 if(e.original!=null&&e.original!==e.text)p('修正前　'+e.original)
 }
 h(num(5)+'　核對清單')
 let gaps=[],last=0
 for(let e of voice){if(e.t>last+2)gaps.push([last,e.t]);last=Math.max(last,e.end||e.t)}
 if(s.length>last+2)gaps.push([last,s.length])
 for(let [a,b] of gaps)p('無逐字稿時間　'+clock(a)+' – '+clock(b)+'（可能為靜音或未辨識）')
 for(let e of rows.filter(e=>e.unknown||e.kind==='未讀取'||e.ocr))p(tag(e)+(e.ocr||'請回查原始資料'))
 p('逐字稿共 '+voice.length+' 段。未自動核實內容是否完整。照片、板書和專名請對照原件。')
 return out.filter(([kind,t])=>kind!=='img'||/^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]+=*$/.test(t))
}
export async function publish(s,review,api,emit){
 const items=blocks(s,review,api)
 let html='<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{max-width:850px;margin:5% auto;padding:0 5%;font:17px/1.75 system-ui;color:#193c42}h2{color:#107469;border-top:2px solid;padding-top:14px}h3{font-size:17px;color:#805523}img{max-width:100%;height:auto;display:block;margin:24px auto 8px}img+p{font-size:15px;color:#386156}button{font:inherit;color:#096655;background:#edf5ef;border:none;cursor:pointer}p{white-space:pre-wrap;overflow-wrap:anywhere}h2,h3{break-after:avoid} @media print{aside{display:none}}nav{display:flex;flex-wrap:wrap;gap:12px}a{color:#075a54}audio{max-width:100%}h1,h2{overflow-wrap:anywhere}@media print{nav,input,audio{display:none}img{break-inside:avoid}p{orphans:3;widows:3}}</style><aside>選擇原音回聽 <input type=file id=f accept="audio/*"><audio controls id=a></audio></aside>'
 let idx=0
 html+='<nav aria-label="章節">'+items.filter(([k])=>k==='h').map(([,t],i)=>'<a href="#part'+i+'">'+esc(t)+'</a>').join(' ')+'</nav>'
 for(let [type,t,alt] of items){let tag={title:'h1',h:'h2',sub:'h3',p:'p'}[type];html+=type==='img'?'<img loading="lazy" alt="'+esc(alt||'課堂附件')+'" src="'+esc(t)+'">':'<'+tag+(type==='h'?' id="part'+idx+++'"':'')+'>'+esc(t).replace(/^\[(\d\d):(\d\d):(\d\d)\]/,(_,h,m,z)=>'<button onclick="a.currentTime='+(3600*h+60*m+Number(z))+';a.play()">'+h+':'+m+':'+z+'</button>')+'</'+tag+'>'}
 html+='<script>f.onchange=()=>a.src=URL.createObjectURL(f.files[0])</script></html>'
 emit('html',new Blob([html],{type:'text/html;charset=utf-8'}))
 let children=[],pdf=new jsPDF({unit:'pt',format:'a4',compress:true}),can=document.createElement('canvas')
 can.width=1240;can.height=1754;let g=can.getContext('2d'),y=0,pg=0
 function fresh(){g.fillStyle='#ffffff';g.fillRect(0,0,1240,1754);g.fillStyle='#167369';g.font='bold 24px sans-serif';g.fillText('ECHO   /   隨堂筆記',86,74);g.fillText(String(++pg).padStart(2,'0'),1100,74);g.fillRect(86,96,1068,3);y=154}
 function finish(){if(pg>1)pdf.addPage();pdf.addImage(can.toDataURL('image/jpeg',.89),'JPEG',0,0,595.28,841.89)}
 function need(n){if(y+n>1665){finish();fresh()}}
 fresh()
 for(let [kind,t] of items){
 if(kind==='img'){
 let im=new Image();im.src=t;await im.decode();let k=Math.min(1050/im.width,1120/im.height),w=Math.round(k*im.width),h=Math.round(k*im.height)
 need(h+136);g.drawImage(im,Math.round((1240-w)/2),y-12,w,h);y+=h+32
 children.push(new Paragraph({children:[new ImageRun({data:Uint8Array.from(atob(t.split(',')[1]),c=>c.charCodeAt(0)),type:t.startsWith('data:image/png')?'png':'jpg',transformation:{width:Math.round(w*.52),height:Math.round(h*.52)}})]}));continue
 }
 let size={p:27,title:50,h:36,sub:29}[kind],color={p:'1D373D',title:'12363C',h:'116B5D',sub:'795825'}[kind]
 if(kind==='h'||kind==='sub')need(kind==='h'&&t.includes('圖解與參考資料')?965:142)
 for(let para of t.split('\n')){
 children.push(new Paragraph({spacing:{before:kind==='h'?250:40,after:110},keepNext:kind==='h'||kind==='sub',children:[new TextRun({text:para.replace(/[\x00-\x08\x0B-\x1F]/g,''),size:Math.round(size*.85),font:'Microsoft JhengHei',bold:kind!=='p',color})]}))
 let font=(kind==='p'?'':'bold ')+size+'px sans-serif',line='',width=0
 function write(){need(size*1.5);g.fillStyle='#'+color;g.font=font;g.fillText(line,88,y,1060);y+=size*1.52;line='';width=0}
 g.font=font
 for(let ch of para){let m=g.measureText(ch).width;if(width+m>1050)write();line+=ch;width+=m}write();y+=10
 }
 }
 finish();emit('pdf',pdf.output('blob'))
 emit('docx',await Packer.toBlob(new Document({sections:[{children}]})))
}
