import {mount,settings} from "./models.js"
const el=k=>document.getElementById(k),main=document.querySelector('main'),columns=document.querySelector('.columns')
const rail=document.createElement('div'),body=document.createElement('div'),tabs=document.createElement('nav'),setup=document.createElement('section')
rail.id='rail';body.id='panels';tabs.id='tabs';tabs.setAttribute('aria-label','錄音與整理')
main.append(rail,body)
rail.append(main.querySelector('header'),main.querySelector('.deck'),el('syncState'),el('status'))
const names=['設定','手記','教材','音檔','紀錄','講義']
const panels=[setup,...columns.querySelectorAll('section')]
const title=el('title').parentElement
setup.append(title,main.querySelector('.top'),el('outline'))
const aiBar=setup.insertBefore(document.createElement('div'),title)
aiBar.id='aiBar';aiBar.className='row'
mount(aiBar.appendChild(document.createElement('button')))
const accounts=aiBar.appendChild(document.createElement('button'))
accounts.id='myAccounts';accounts.textContent='連結 AI 帳號';accounts.onclick=()=>settings('mine')
panels[3].append(title.querySelector('#recommend'),title.querySelector('#dictionary'))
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
window.echoPanel=pick
const resize=()=>{
 const v=window.visualViewport
 if(v&&v.scale===1)document.documentElement.style.setProperty('--usable',Math.floor(v.height)+'px')
}
resize();window.visualViewport?.addEventListener('resize',resize)
