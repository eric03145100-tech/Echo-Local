import {test} from 'node:test'
import assert from 'node:assert/strict'
import {steps,topics,figures,usable} from '../web/lesson.js'
const note=(text,t=null)=>({kind:'手記',text,t})
test('A flow requires an explicitly ordered sequence',()=>{
 assert.deepEqual(steps('提問 → 調查 → 分析'),['提問','調查','分析'])
 assert.equal(steps('先訪問，接著統計，最後確認。').length,3)
 for(const t of ['不是先訪問，再確認。','曾說提問與觀察。','提問 → 調查？','步驟一','A → B → C → D → E → F'])assert.deepEqual(steps(t),[])
})
test('Separate evidence from externally sourced images, OCR, drafts, speaker hints and gaps',()=>{
 const source=e=>'#'+e.t
 const rows=[note('定義',1),note('例如',3),note('繳交作業',12)]
 for(const e of [{kind:'授權配圖'},{kind:'AI 草稿'},{unknown:true},{ocr:'OCR 待核'},{speakerAuto:true}]){
  const q={...note('先訂時間，再準備圖片。'),...e}
  assert.ok(!usable(q));rows.push(q)
 }
 assert.equal(topics(rows).length,3)
 const v=figures(rows,'研究方法',source,'大學講義')
 assert.deepEqual(v.map(x=>x.type),['map','timeline'])
 assert.ok(!JSON.stringify(v).includes('準備圖片'))
 assert.equal(figures([note('分析 → 討論')],'報告',source,'課堂')[0].type,'steps')
})
