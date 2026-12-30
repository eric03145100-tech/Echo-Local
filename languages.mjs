// The token IDs are exported from the bundled multilingual Whisper generation_config.json.
export const tokenFor=Object.freeze({"af":50327,"am":50334,"ar":50272,"as":50350,"az":50304,"ba":50355,"be":50330,"bg":50292,"bn":50302,"bo":50347,"br":50309,"bs":50315,"ca":50270,"cs":50283,"cy":50297,"da":50285,"de":50261,"el":50281,"en":50259,"es":50262,"et":50307,"eu":50310,"fa":50300,"fi":50277,"fo":50338,"fr":50265,"gl":50319,"gu":50333,"haw":50352,"ha":50354,"he":50279,"hi":50276,"hr":50291,"ht":50339,"hu":50286,"hy":50312,"id":50275,"is":50311,"it":50274,"ja":50266,"jw":50356,"ka":50329,"kk":50316,"km":50323,"kn":50306,"ko":50264,"la":50294,"lb":50345,"ln":50353,"lo":50336,"lt":50293,"lv":50301,"mg":50349,"mi":50295,"mk":50308,"ml":50296,"mn":50314,"mr":50320,"ms":50282,"mt":50343,"my":50346,"ne":50313,"nl":50271,"nn":50342,"no":50288,"oc":50328,"pa":50321,"pl":50269,"ps":50340,"pt":50267,"ro":50284,"ru":50263,"sa":50344,"sd":50332,"si":50322,"sk":50298,"sl":50305,"sn":50324,"so":50326,"sq":50317,"sr":50303,"su":50357,"sv":50273,"sw":50318,"ta":50287,"te":50299,"tg":50331,"th":50289,"tk":50341,"tl":50348,"tr":50268,"tt":50351,"uk":50280,"ur":50290,"uz":50337,"vi":50278,"yi":50335,"yo":50325,"zh":50260})
export const codes=Object.keys(tokenFor)
export const allowed=code=>typeof code==='string'&&Object.hasOwn(tokenFor,code)
let display
try{display=new Intl.DisplayNames('zh-Hant-TW',{type:'language'})}catch{}
const names={zh:'中文（華語）',en:'英文',ja:'日文',ko:'韓文',de:'德文',fr:'法文',es:'西班牙文',jw:'爪哇語',nan:'臺灣台語（閩南語）',mix:'中英夾雜',yue:'粵語（中文近似）','':'自動判斷'}
export function langName(code){
 if(Object.hasOwn(names,code))return names[code]
 return allowed(code)?display?.of(code)||code:'未辨識'
}
export function mountLanguages(el,describe){
 const usual=['zh','en','ja','ko','es','fr','de','vi','th','id','pt','it','ar','ru']
 const group=(title,items)=>{
  const g=document.createElement('optgroup');g.label=title
  for(const code of items)g.append(new Option(langName(code)+' · '+code.toUpperCase(),code))
  el.append(g)
 }
 el.replaceChildren(new Option('自動判斷 · '+codes.length+' 語言',''),new Option('中英夾雜','mix'),new Option('臺灣台語 · 電腦助手','nan'),new Option('粵語 · 中文近似','yue'))
 group('常用語言',usual)
 group('其他語言',codes.filter(c=>!usual.includes(c)).sort((a,b)=>langName(a).localeCompare(langName(b),'zh-Hant')))
 const helper=document.createElement('a')
 helper.textContent='下載台語助手與說明'
 helper.href='https://github.com/eric03145100-tech/Echo-Local/releases/download/v9.7.0/Echo-Taigi-Helper.zip'
 helper.target='_blank';helper.rel='noreferrer noopener'
 describe.after(helper)
 let granted=false
 function hint(){
  const code=el.value
  helper.hidden=code!=='nan'
  describe.textContent=code==='nan'?'台語需在同一台電腦啟動助手。輸出為華語漢字，手機可先錄音或匯入台語字幕。':code==='yue'?'這版 Whisper 沒有獨立粵語語碼，會用中文模式近似轉寫，請核對。':code==='mix'?'依停頓切分，各段在中、英之間判斷。同一句快速切換仍可能漏字。':code?'依指定語言轉寫原文。若語言有變，請改選自動判斷。':'每段自動辨識原文。短句、方言或雜音可能誤判，可手動指定。台語請另選電腦助手。'
 }
 function consent(){
  if(el.value!=='nan'||granted)return true
  granted=confirm('允許本頁把台語音訊送到這台電腦的 127.0.0.1:8769 轉寫嗎？請先啟動可信任的 Echo 台語助手。音訊不會送至雲端。取消將保留原音，略過台語轉寫。')
  return granted
 }
 el.value=''
 hint()
 return {consent,hint,granted:()=>granted}
}
export function chooseLanguage(logits,choices=codes){
 let best=-Infinity,chosen=''
 for(const code of choices){
  if(!allowed(code))continue
  const n=logits[tokenFor[code]]
  if(Number.isFinite(n)&&n>best){best=n;chosen=code}
 }
 if(!chosen)throw Error('無法判斷語言，請在音檔頁指定語言。')
 return chosen
}
export async function detect(model,Tensor,pcm,pool){
 const decoder_input_ids=new Tensor('int64',BigInt64Array.of(50258n),[1,1])
 let features,outputs
 try{
  features=(await model.processor(pcm)).input_features
  outputs=await model.model.forward({input_features:features,decoder_input_ids})
  return chooseLanguage(outputs.logits.data,pool)
 }finally{
  for(const t of Object.values(outputs||{}))t?.dispose?.()
  decoder_input_ids.dispose?.();features?.dispose?.()
 }
}
export function speechPresent(pcm){
 if(!pcm?.length||pcm.length<3200)return false
 let e=0
 for(let i=0;i<pcm.length;i+=4)e+=pcm[i]*pcm[i]
 return e*4>pcm.length*1e-8
}
// Split at most three times per 12s chunk, between phrases, never mid-word by time alone.
export function phrases(pcm){
 const parts=[],window=320
 let quiet=0,from=0
 for(let i=0;i+window<=pcm.length&&parts.length<3;i+=window){
  let energy=0
  for(let j=i;j<i+window;j++)energy+=pcm[j]*pcm[j]
  if(energy/window<1e-8){quiet+=window;continue}
  const cut=i-Math.floor(quiet/2)
  if(quiet>=4800&&cut-from>=16000&&pcm.length-cut>=16000&&speechPresent(pcm.subarray(from,cut))){
   parts.push(pcm.subarray(from,cut));from=cut
  }
  quiet=0
 }
 parts.push(pcm.subarray(from))
 return parts
}
// Gain applies to the recognition copy. Stored audio is unchanged.
export function normalized(pcm){
 let peak=0
 for(const x of pcm)peak=Math.max(peak,Math.abs(x))
 if(!peak||peak>=.4)return pcm
 const gain=Math.min(250,.65/peak)
 return pcm.map(x=>x*gain)
}
export async function listen(model,Tensor,pcm,lang,repeated,check=false,personal=false){
 const parts=lang==='mix'?phrases(pcm):[pcm],texts=[],languages=[]
 for(const part of parts){
  if(!speechPresent(part))continue
  const segment=normalized(part)
  const code=lang==='yue'?'zh':allowed(lang)?lang:await detect(model,Tensor,segment,lang==='mix'?['zh','en']:codes)
  const a=await model(segment,{task:'transcribe',language:code,max_new_tokens:220})
  const text=a.text.trim()
  if(!check&&repeated(text)){
   if(personal)throw Error('個人模型出現重複輸出')
   continue
  }
  if(text){texts.push(text);languages.push(code)}
 }
 return {text:texts.join(' '),languages}
}

export function mountPrecision(select,hint,blocked,say){
 const panel=document.createElement('details')
 panel.id='moreAudio'
 panel.innerHTML='<summary>電腦高精度轉寫</summary><small>需先在本機安裝多語助手，首次下載模型約 574 MB。台語請用上方語言選單的專用助手。</small><div class="row"><a target="_blank" rel="noreferrer noopener" href="https://github.com/eric03145100-tech/Echo-Local/releases/download/v9.7.0/Echo-Turbo-Helper.zip">下載多語助手與說明</a><label><input id="turboMode" type="checkbox" style="width:auto"> 使用 Whisper Turbo</label></div>'
 const box=panel.querySelector('input')
 hint.parentElement.insertBefore(panel,hint.nextElementSibling.nextElementSibling)
 const label=panel.querySelector('summary')
 let active=false
 box.onchange=()=>{
  if(blocked()){box.checked=active;say('請等錄音和轉寫完成再切換。');return}
  if(box.checked&&select.value==='nan'){box.checked=false;say('台語請使用專用助手。');return}
  if(box.checked&&!confirm('允許這個分頁將音訊送到本機 127.0.0.1:8770 的多語助手？請先確認是自己啟動的 Echo 助手。'))box.checked=false
  active=box.checked
  label.textContent=active?'電腦高精度轉寫 · 已開啟':'電腦高精度轉寫'
 }
 return ()=>active&&select.value!=='nan'
}
