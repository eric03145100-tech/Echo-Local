import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

function luminance(hex){
 const [r,g,b]=hex.match(/../g).map(v=>parseInt(v,16)/255).map(x=>x<=0.04045?x/12.92:((x+0.055)/1.055)**2.4)
 return 0.2126*r+0.7152*g+0.0722*b
}

const css=readFileSync(new URL('../web/appearance.css',import.meta.url),'utf8')
const colors={}
for(const [i,block] of css.split('@media screen {').entries()){
 Object.assign(colors,Object.fromEntries([...block.matchAll(/--([\w-]+): #([a-f\d]{6});/g)].map(m=>[m[1],luminance(m[2])])))
 const palette={...colors}
 test((i?'Dark':'Light')+' text and button labels meet WCAG AA contrast',()=>{
  for(const [bg,fg] of Object.entries({
   page:['ink','muted','link'],paper:['ink','muted','link','warn'],field:['ink','muted'],
   chosen:['link'],soft:['link'],action:['on-action'],record:['record-text'],
   deck:['deck-text','deck-muted'],'deck-key':['deck-text'],highlight:['caution']
  })){
   for(const key of fg){
    const a=palette[bg],b=palette[key]
    const ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05)
    assert.ok(ratio>=4.5,key+' on '+bg+' = '+ratio)
   }
  }
 })
}
