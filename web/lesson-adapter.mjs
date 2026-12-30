// The frozen language model is never altered. Load the rank-four update only
// for a single short note and restrict its completion to four labels.
const prefix='筆記分類：A課堂知識，B作業待辦，C會議決議，D其他。只填一個英文字母。筆記：'
export function classificationPrompt(s){
 const clean=(typeof s==='string'?s:'').replace(/[<>｜|]/g,' ').replace(/\s+/gu,' ').trim()
 if(!clean||Array.from(clean).length>120||!/[\p{L}\p{N}]/u.test(clean))throw Error('請提供最多 120 字的手記或逐字稿。')
 return prefix+clean+'　類別：'
}
export const labelFor=code=>new Map([['A','課堂知識'],['B','作業待辦'],['C','會議決議']]).get(typeof code==='string'?code.trim():'')||''
export async function studyWeights(m){
 const spec=m&&typeof m.id==='string'&&Object.hasOwn(weights,m.id)?weights[m.id]:null
 if(!spec||spec.base!==m.sha)throw Error('這一版模型沒有相符的標籤權重。')
 const response=await fetch(new URL(spec.file,import.meta.url),{credentials:'same-origin',redirect:'error'})
 if(!response.ok)throw Error('標籤權重載入失敗，請先完成 Echo 更新。')
 const buf=await response.arrayBuffer()
 const actual=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buf)),n=>n.toString(16).padStart(2,'0')).join('')
 if(actual!==spec.hash)throw Error('標籤權重未通過核對，請更新 Echo 後再試。')
 return new Blob([buf],{type:'application/octet-stream'})
}

export const weights={
 "Qwen3.5-0.8B": {
  "file": "study-q08.gguf",
  "hash": "58797c3ac35bc96fbed692d7246cf47868076521f3144d3d46f285f003327399",
  "base": "bd258782e35f7f458f8aced1adc053e6e92e89bc735ba3be89d38a06121dc517"
 },
 "Qwen3.5-2B": {
  "file": "study-q2.gguf",
  "hash": "6d874cba2cf50ab1efe78766171bc842768540ec5f232ae3227f7af32930d7de",
  "base": "aaf42c8b7c3cab2bf3d69c355048d4a0ee9973d48f16c731c0520ee914699223"
 },
 "Qwen3.5-4B": {
  "file": "study-q4.gguf",
  "hash": "7f55b2e05626b145bf353c39225e3f11c3017d4827c9316caedbc38a81989d78",
  "base": "00fe7986ff5f6b463e62455821146049db6f9313603938a70800d1fb69ef11a4"
 },
 "DeepSeek-R1-Distill-Qwen-1.5B": {
  "file": "study-r1.gguf",
  "hash": "a65e54b664b1edd9cca090d0e493cf72c537c509e556b59cb641027a43462391",
  "base": "f3bdf9cf31dee4b57ae4e455a1cb0d01b5c2c1b50d72d3112141c195506c2840"
 }
}
