// Answers about the product and lookups in the bundled bilingual glossary
// work without an account, a model download, or access to the user's notes.
export function quickAnswer(question,terms){
 const q=question.trim().toLowerCase().replace(/[？?！!。]+$/,'')
 if(/^(你好|嗨|哈囉|hi|hello|你是誰|你會什麼|你能做什麼|怎麼用)$/.test(q))
  return '我是 Echo。選「問筆記」可以找原句、查待辦或輸入 /摘要。一般問答可以問操作、查中英術語，也能在開啟聯網後詢問其他問題。'
 if(/^(怎麼|如何|要怎麼|我要怎麼)(備份|匯出)(錄音|音檔|資料|筆記)?$/.test(q))
  return '開啟要備份的檔案，點「儲存與備份」並選擇位置，按「準備備份」後另存 ZIP。背景錄音的原始檔要另外匯出。'
 if(/^(怎麼|如何|要怎麼|我要怎麼)(建立|新增|製作)(技能|模板|範本)$/.test(q))
  return '切換到「問筆記」，輸入 /建立技能 或 /新增模板。跟著問題輸入名稱和需求，就能存到這台裝置。'
 if(/^(怎麼|如何|要怎麼|我要怎麼)(整理|摘要)(筆記|錄音|重點|講義)?$/.test(q))
  return '先加入手記或逐字稿，切換到「問筆記」並選擇檔案範圍，按 /摘要。需要輸出時，回到「講義」。'
 const word=q.replace(/^(請問|請幫我|什麼是|查詢|查|翻譯)\s*/,'').replace(/(的)?(英文|中文)(是什麼|怎麼說|怎麼寫|翻譯)?$/,'').trim()
 if(!word)return ''
 const pairs=new Set()
 for(const group of Object.values(terms)){
  for(const [zh,en] of group)if(typeof zh==='string'&&typeof en==='string'&&(zh.toLowerCase()===word||en.toLowerCase()===word))pairs.add(zh+' · '+en)
  if(pairs.size>=5)break
 }
 return pairs.size?'本機詞庫的中英對照\n'+[...pairs].slice(0,5).join('\n'):''
}
export function keywords(q){
 return q.replace(/請問|幫我|老師|什麼時候|什麼|多少|幾公尺|幾公分|幾點|哪天|怎麼|為什麼|提到|哪些|有沒有|告訴我|[了的嗎呢是？?]/g,' ').trim()
}
// Avoid presenting a title-only hit or an unrelated number as evidence.
export function relevant(q,text){
 const nums='[0-9０-９零一兩二三四五六七八九十百千萬半]'
 if(/多少錢|價格|費用|報價/.test(q)&&!/(元|塊|費|價|[$＄]|ntd)/i.test(text))return false
 if(/幾公尺|幾公分|幾米|多少錢|幾個|多少公尺|幾點|幾天/.test(q)&&!new RegExp(nums).test(text))return false
 if(/幾公尺|幾公分|幾米|多少公尺/.test(q)&&!/(公尺|公分|米|毫米|\d\s*(mm|cm|m)\b)/i.test(text))return false
 if(/何時|哪天|幾點|什麼時候|哪一天/.test(q)&&!/(週|星期|禮拜|[今明昨後]天|[日月點時]|\d[:/\-]\d)/.test(text))return false
 return true
}
