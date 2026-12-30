// Offline, print-resolution diagrams. All coordinates below use a 1200 × 800 design grid.
export function diagram(type,nodes){
  const c=document.createElement('canvas')
  c.width=1800;c.height=1200
  const g=c.getContext('2d')
  g.scale(1.5,1.5)
  const ink='#113D38',dark='#214A44',muted='#44675F',accent='#B1452C',line='#C7DAD2',pale='#F2F8F5'
  const clean=s=>String(s??'').slice(0,1800).replace(/\s+/g,' ').trim()
  const list=(Array.isArray(nodes)?nodes:[]).slice(0,5).map(n=>({
    title:clean(n?.title)||'未命名',detail:clean(n?.detail),source:clean(n?.source)
  }))
  const count=list.length
  g.fillStyle='white';g.fillRect(0,0,1200,800)
  g.lineCap='round';g.lineJoin='round';g.textBaseline='middle'
  function font(size,bold=false){
    g.font=(bold?'700 ':'400 ')+size+'px "PingFang TC","Noto Sans CJK TC","Microsoft JhengHei",sans-serif'
  }
  function write(str,x,y,color,align='left'){
    g.fillStyle=color;g.textAlign=align;g.fillText(str,x,y)
  }
  function path(points,color=muted,width=3){
    g.beginPath();g.strokeStyle=color;g.lineWidth=width
    points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y))
    g.stroke()
  }
  function dot(x,y,r,color){
    g.beginPath();g.arc(x,y,r,0,2*Math.PI);g.fillStyle=color;g.fill()
  }
  function box(x,y,w,h,fill,border){
    const r=20
    g.beginPath();g.moveTo(x+r,y)
    g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r)
    g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath()
    g.fillStyle=fill;g.fill()
    if(border){g.strokeStyle=border;g.lineWidth=2;g.stroke()}
  }
  // Measure actual glyph widths, keeping a short Latin word intact when it fits.
  const fits=(s,w)=>g.measureText(s).width<=w
  function lines(s,w,limit){
    let row='',rows=[]
    for(const part of s.match(/(?:[A-Za-z0-9_-]+|.)[、，。！？：；）》」』]*/gu)||[]){
      for(const ch of fits(part,w)?[part]:Array.from(part)){
        if(!fits(row+ch,w)){
          if(rows.length===limit-1){
            const end=Array.from(row.trimEnd())
            while(end.length&&!fits(end.join('')+'…',w))end.pop()
            return [...rows,end.join('')+'…']
          }
          rows.push(row.trimEnd());row=''
        }
        if(row||ch.trim())row+=ch
      }
    }
    return row?[...rows,row.trimEnd()]:rows
  }
  const isMap=type==='map',isTime=type==='timeline'
  const heading=isMap?'概念圖':isTime?'時間線':'步驟流程圖'
  path([[42,36],[42,70]],accent,8)
  font(37,true);write(heading,66,51,ink)
  font(23);write(count+(isMap?' 個概念':isTime?' 個時間點':' 個步驟'),1160,53,muted,'right')
  path([[40,100],[1160,100]],line,2)
  function panel(i,cx,cy,w,h,central=false){
    const n=list[i],left=cx-w/2,top=cy-h/2,inside=w-44
    box(left,top,w,h,central?ink:pale,central?null:line)
    const number=!isMap
    if(number){
      dot(cx,top,23,accent)
      font(23,true);write(String(i+1),cx,top-1,'#fff','center')
    }
    const titleSize=central?32:29
    font(titleSize,true)
    const titles=lines(n.title,inside,2)
    font(23)
    const available=h-(number?46:33)-titles.length*38-(n.source?49:0)-10
    const details=lines(n.detail,inside,Math.max(1,Math.floor(available/32)))
    const bodyHeight=titles.length*38+(details.length?10+details.length*32:0)
    let y=cy+(number?11:0)-(n.source?22:0)-bodyHeight/2
    font(titleSize,true)
    for(const t of titles){write(t,cx,y+18,central?'#fff':ink,'center');y+=38}
    font(23);y+=10
    for(const t of details){write(t,cx,y+15,central?'#E1F1EC':dark,'center');y+=32}
    if(n.source){
      const base=top+h
      path([[left+24,base-48],[left+w-24,base-48]],central?'#487368':line,1.5)
      font(20,true)
      write(lines(n.source,inside,1)[0],cx,base-25,central?'#FFCEAE':accent,'center')
    }
  }
  function arrow(points){
    path(points,accent,5)
    const [x,y]=points.at(-1),[px,py]=points.at(-2)
    const dx=Math.sign(x-px),dy=Math.sign(y-py)
    path([[x-dx*14+dy*11,y-dy*14+dx*11],[x,y],[x-dx*14-dy*11,y-dy*14-dx*11]],accent,5)
  }
  if(!count){
    font(31);write('尚無資料',600,440,muted,'center')
  }else if(isTime){
    const gap=Math.min(196,660/count),first=440-(count-1)*gap/2
    if(count>1)path([[280,first],[280,first+gap*(count-1)]],'#81A79A',4)
    list.forEach((n,i)=>{
      const y=first+gap*i
      dot(280,y,16,'#fff');dot(280,y,12,accent);dot(280,y,5,'#fff')
      font(24,true)
      const label=n.source||String(i+1).padStart(2,'0')
      const stamp=label.match(/^(\d{1,3}:\d{2}(?::\d{2})?)(?:\s*[・·｜|]\s*|\s+)(.+)$/)
      const source=stamp?[stamp[1],...lines(stamp[2],211,2)]:lines(label,211,3)
      source.forEach((s,j)=>{
        font(j?21:24,!j)
        write(s,242,y+32*(j-(source.length-1)/2),j?muted:accent,'right')
      })
      font(30,true)
      const title=lines(n.title,830,gap>160?2:1)
      font(24)
      const desc=lines(n.detail,830,gap>160?3:2)
      let y0=y-(title.length*39+desc.length*32+(desc.length?8:0))/2
      font(30,true)
      for(const s of title){write(s,323,y0+19,ink);y0+=39}
      y0+=8;font(24)
      for(const s of desc){write(s,323,y0+16,dark);y0+=32}
      if(i<count-1)path([[323,y+gap/2],[1160,y+gap/2]],line,1.5)
    })
  }else if(isMap){
    // Unheaded branches indicate a relationship, never a causal or temporal link.
    const cx=count===2?375:600
    const sides=[[],[],[[825,440]],[[198,440],[1002,440]],
      [[198,440],[1002,262],[1002,618]],[[198,262],[1002,262],[198,618],[1002,618]]][count]
    sides.forEach(([x,y],j)=>{
      const mid=(x+cx)/2
      path([[cx,440],[mid,440],[mid,y],[x,y]],'#629484',4)
      if(y!==440)dot(mid,440,7,accent)
      panel(j+1,x,y,318,270)
    })
    panel(0,cx,440,count===1?620:334,310,true)
  }else{
    const rows=count>3?2:1,h=rows===1?370:246
    const cols=rows===1?count:count===5?3:2
    const w=cols===3?320:cols===2?448:630
    const spacing=cols===3?400:548
    const places=list.map((_,i)=>i<cols?[600+(i-(cols-1)/2)*spacing,rows===1?445:272]:[600+(.5-(i-cols))*spacing,618])
    places.forEach(([x,y],i)=>{
      if(i){
        const [px,py]=places[i-1]
        const sign=Math.sign(x-px)
        if(y===py)arrow([[px+sign*(w/2+13),y],[x-sign*(w/2+14),y]])
        else arrow([[px,py+h/2+10],[px,434],[x,434],[x,y-h/2-33]])
      }
      panel(i,x,y,w,h)
    })
  }
  return c.toDataURL('image/jpeg',.94)
}
