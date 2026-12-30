import {mount,settings} from "./models.js"
const el=k=>document.getElementById(k),main=document.querySelector('main'),columns=document.querySelector('.columns')
const rail=document.createElement('div'),body=document.createElement('div'),tabs=document.createElement('nav'),setup=document.createElement('section')
rail.id='rail';body.id='panels';tabs.id='tabs';tabs.setAttribute('aria-label','錄音與整理')
main.append(rail,body)
rail.append(main.querySelector('header'),main.querySelector('.deck'),el('syncState'),el('status'))
const names=['筆記','教材','音檔','紀錄','講義']
const [editor,...otherPanels]=columns.querySelectorAll('section')
const panels=[setup,...otherPanels]
const title=el('title').parentElement
const options=document.createElement('details')
options.id='lessonOptions'
options.innerHTML='<summary>筆記設定</summary>'
options.append(main.querySelector('.top'),el('outline'),el('photoSetting'))
setup.append(title,editor,options)
body.append(setup);title.id='titleRow'
const subjectLine=document.createElement('div')
subjectLine.id='courseLine'
subjectLine.innerHTML='<button id="coursePick" aria-haspopup="dialog"><span>選擇科目（選填）</span><small></small></button>'
subjectLine.append(el('dictionary'))
setup.insertBefore(subjectLine,title.nextSibling)
const more=setup.appendChild(document.createElement('details'))
more.id='actionsMenu';more.innerHTML='<summary>AI 模型、帳號與學習</summary>'
const aiBar=more.appendChild(document.createElement('div'))
aiBar.id='aiBar';aiBar.className='row'
mount(aiBar.appendChild(document.createElement('button')))
const accounts=aiBar.appendChild(document.createElement('button'))
accounts.id='myAccounts';accounts.textContent='連結 AI 帳號';accounts.onclick=()=>settings('mine')
const simple=aiBar.appendChild(document.createElement('a'))
simple.textContent='輕量版';simple.href='./lite.html'
const downloads=aiBar.appendChild(document.createElement('a'))
downloads.textContent='下載軟體';downloads.href='https://github.com/eric03145100-tech/Echo-Local/releases';downloads.rel='noopener noreferrer';downloads.target='_blank'
el('recommend').hidden=true
const alt=document.createElement('div');alt.id='otherDict'
setup.insertBefore(alt,more)
new MutationObserver(()=>{let on=subjectLine.hidden;alt.hidden=!on;(on?alt:subjectLine).append(el('dictionary'));el('recommend').hidden=!on;if(on)alt.append(el('recommend'))}).observe(subjectLine,{attributes:true,attributeFilter:['hidden']})
title.style.marginBottom='12px'
body.append(tabs,...panels);columns.remove()
function pick(i){
 panels.forEach((p,j)=>{p.hidden=i!==j;tabs.children[j].setAttribute('aria-pressed',String(i===j))})
 panels[i].scrollTop=0
}
names.forEach((name,i)=>{
 let b=document.createElement('button');b.textContent=name;b.onclick=()=>pick(i);tabs.append(b)
})
pick(0)
window.echoPanel=i=>pick(i>0?i-1:0)
const resize=()=>{
 const v=window.visualViewport
 if(v&&v.scale===1)document.documentElement.style.setProperty('--usable',Math.floor(v.height)+'px')
}
resize();window.visualViewport?.addEventListener('resize',resize)
